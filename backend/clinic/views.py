from django.shortcuts import render
from rest_framework.decorators import api_view, permission_classes
from .permissions import IsAdminRole, IsClinicalStaff, CanRegisterStudent, CanSelfTriage
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import *
from .serializers import *
from django.conf import settings
import json
from google import genai


# Models the Admin Dashboard is allowed to add to and delete from
ADMIN_MODELS = {
    'doctors': Doctor,
    'departments': Department,
    'labtests': LabTest,
    'hospitals': Hospital,
    'diagnoses': DiagnosisPreset,
    'inventory': InventoryItem,
}


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_all_data(request):
    user = request.user
    role = getattr(user, 'role', None)

    # Lookup tables are not personal data — safe for any authenticated user
    lookups = {
        'doctors': DoctorSerializer(Doctor.objects.all(), many=True).data,
        'departments': DepartmentSerializer(Department.objects.all(), many=True).data,
        'labTests': LabTestSerializer(LabTest.objects.all(), many=True).data,
        'hospitals': HospitalSerializer(Hospital.objects.all(), many=True).data,
        'diagnoses': DiagnosisPresetSerializer(DiagnosisPreset.objects.all(), many=True).data,
    }

    if role == 'STUDENT':
        # SSO-provisioned student accounts are named "sc-<studentId>"
        sid = user.username[3:] if user.username.startswith('sc-') else None

        if not sid:
            return Response({
                'students': [], 'queue': [], 'inventory': [], 'beds': [],
                'certificates': [], 'dormClusters': [], 'bloodDonors': [], 'ambulances': [],
                **lookups,
            })

        # QueueEntry.student is a JSONField — filter on its studentId key
        my_queue = QueueEntry.objects.filter(student__studentId=sid)

        return Response({
            'students': StudentSerializer(Student.objects.filter(studentId=sid), many=True).data,
            'queue': QueueEntrySerializer(my_queue, many=True).data,
            'inventory': [],
            'beds': [],
            'certificates': MedicalCertificateSerializer(
                MedicalCertificate.objects.filter(studentId=sid), many=True).data,
            'dormClusters': [],
            'bloodDonors': [],
            'ambulances': [],
            **lookups,
        })

    # Staff / admin: full data
    data = {
        'students': StudentSerializer(Student.objects.all(), many=True).data,
        'queue': QueueEntrySerializer(QueueEntry.objects.all(), many=True).data,
        'inventory': InventoryItemSerializer(InventoryItem.objects.all(), many=True).data,
        'beds': WardBedSerializer(WardBed.objects.all(), many=True).data,
        'certificates': MedicalCertificateSerializer(MedicalCertificate.objects.all(), many=True).data,
        'dormClusters': CampusOutbreakZoneSerializer(CampusOutbreakZone.objects.all(), many=True).data,
        'bloodDonors': BloodDonorRecordSerializer(BloodDonorRecord.objects.all(), many=True).data,
        'ambulances': AmbulanceUnitSerializer(AmbulanceUnit.objects.all(), many=True).data,
        **lookups,
    }
    return Response(data)


@api_view(['POST'])
@permission_classes([IsAdminRole])
def seed_data(request):
    # Clear existing data
    Student.objects.all().delete()
    QueueEntry.objects.all().delete()
    InventoryItem.objects.all().delete()
    WardBed.objects.all().delete()
    MedicalCertificate.objects.all().delete()
    CampusOutbreakZone.objects.all().delete()
    BloodDonorRecord.objects.all().delete()
    AmbulanceUnit.objects.all().delete()
    Doctor.objects.all().delete()
    Department.objects.all().delete()
    LabTest.objects.all().delete()
    Hospital.objects.all().delete()
    DiagnosisPreset.objects.all().delete()

    # Insert new data from React
    for s in request.data.get('students', []): Student.objects.create(**s)
    for q in request.data.get('queue', []): QueueEntry.objects.create(**q)
    for i in request.data.get('inventory', []): InventoryItem.objects.create(**i)
    for b in request.data.get('beds', []): WardBed.objects.create(**b)
    for c in request.data.get('certificates', []): MedicalCertificate.objects.create(**c)
    for d in request.data.get('dormClusters', []): CampusOutbreakZone.objects.create(**d)
    for bd in request.data.get('bloodDonors', []): BloodDonorRecord.objects.create(**bd)
    for a in request.data.get('ambulances', []): AmbulanceUnit.objects.create(**a)
    for doc in request.data.get('doctors', []): Doctor.objects.create(**doc)
    for dept in request.data.get('departments', []): Department.objects.create(**dept)
    for lt in request.data.get('labTests', []): LabTest.objects.create(**lt)
    for hosp in request.data.get('hospitals', []): Hospital.objects.create(**hosp)
    for diag in request.data.get('diagnoses', []): DiagnosisPreset.objects.create(**diag)

    return Response({'status': 'Database Seeded Successfully'})


@api_view(['POST'])
@permission_classes([CanRegisterStudent])
def add_student(request):
    student_id = request.data.get('studentId')
    if not student_id:
        return Response({"error": "Student ID is required"}, status=400)

    defaults = {k: v for k, v in request.data.items() if k != 'id'}
    obj, created = Student.objects.update_or_create(
        studentId=student_id,
        defaults=defaults
    )
    return Response(request.data, status=201 if created else 200)

@api_view(['POST'])
@permission_classes([CanSelfTriage])
def add_to_queue(request):
    queue_id = request.data.get('id')
    if not queue_id:
        return Response({"error": "Queue ID is required"}, status=400)

    defaults = {k: v for k, v in request.data.items() if k != 'id'}

    if getattr(request.user, 'role', None) == 'STUDENT':
        sid = request.user.username[3:] if request.user.username.startswith('sc-') else None
        if not sid:
            return Response({"error": "Student account not linked"}, status=403)

        student_obj = Student.objects.filter(studentId=sid).first()
        if not student_obj:
            return Response({"error": "No student record for this account"}, status=403)

        existing = QueueEntry.objects.filter(id=queue_id).first()
        if existing and (existing.student or {}).get('studentId') != sid:
            return Response({"error": "Cannot modify another student's ticket"}, status=403)

        # server decides the student — ignore whatever the client sent
        defaults['student'] = StudentSerializer(student_obj).data

    obj, created = QueueEntry.objects.update_or_create(id=queue_id, defaults=defaults)
    return Response(request.data, status=201 if created else 200)
@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_queue(request, pk):
    QueueEntry.objects.filter(id=pk).update(**request.data)
    return Response({'status': 'updated'})


@api_view(['POST'])
@permission_classes([IsClinicalStaff])
def add_certificate(request):
    cert_id = request.data.get('id')
    if not cert_id:
        return Response({"error": "Certificate ID is required"}, status=400)

    defaults = {k: v for k, v in request.data.items() if k != 'id'}
    obj, created = MedicalCertificate.objects.update_or_create(
        id=cert_id,
        defaults=defaults
    )
    return Response(request.data, status=201 if created else 200)


@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_certificate(request, pk):
    MedicalCertificate.objects.filter(id=pk).update(**request.data)
    return Response({'status': 'updated'})


@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_bed(request, pk):
    WardBed.objects.filter(bedNumber=pk).update(**request.data)
    return Response({'status': 'updated'})


@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_inventory(request, pk):
    InventoryItem.objects.filter(id=pk).update(**request.data)
    return Response({'status': 'updated'})


@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_dorm(request, pk):
    CampusOutbreakZone.objects.filter(id=pk).update(**request.data)
    return Response({'status': 'updated'})


@api_view(['PUT'])
@permission_classes([IsClinicalStaff])
def update_ambulance(request, pk):
    AmbulanceUnit.objects.filter(id=pk).update(**request.data)
    return Response({'status': 'updated'})


# --- DYNAMIC ADMIN CRUD ENDPOINTS ---

@api_view(['POST'])
@permission_classes([IsAdminRole])
def add_generic_item(request, model_name):
    model = ADMIN_MODELS.get(model_name.lower())
    if not model:
        return Response({"error": "Invalid model name"}, status=400)

    item_id = request.data.get('id')
    if not item_id:
        return Response({"error": "ID is required"}, status=400)

    defaults = {k: v for k, v in request.data.items() if k != 'id'}
    try:
        obj, created = model.objects.update_or_create(id=item_id, defaults=defaults)
    except Exception as e:
        return Response({"error": str(e)}, status=400)
    return Response({"status": "success", "created": created})


@api_view(['DELETE'])
@permission_classes([IsAdminRole])
def delete_generic_item(request, model_name, pk):
    model = ADMIN_MODELS.get(model_name.lower())
    if not model:
        return Response({"error": "Invalid model name"}, status=400)

    model.objects.filter(id=pk).delete()
    return Response({'status': 'deleted'})


# --- AI ENDPOINTS ---
@api_view(['POST'])
@permission_classes([IsClinicalStaff])
def clinical_analysis(request):
    data = request.data
    fallback = {
        "studentId": data.get('student', {}).get('studentId', 'UNKNOWN'),
        "differentialDiagnoses": [
            {"diagnosis": data.get('provisionalDiagnosis', 'Acute Gastritis'), "confidence": "HIGH",
             "rationale": "Clinical presentation matches."},
            {"diagnosis": "Enteric Fever", "confidence": "MODERATE", "rationale": "Common in dorm clusters."}
        ],
        "redFlags": ["Monitor hydration status closely."],
        "recommendedWorkup": ["Widal Test", "Stool Microscopy"],
        "contraindicationWarnings": ["No allergies detected."],
        "examExcuseEvaluation": {"eligible": True, "recommendedDays": 3,
                                 "academicImpactNote": "Approved under Senate Art 48."},
        "clinicalSummary": "Patient requires symptomatic management."
    }

    if not settings.GEMINI_API_KEY:
        return Response(fallback)

    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = f"Analyze this clinical case and return ONLY JSON: {json.dumps(data)}"
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        text = response.text.replace('```json', '').replace('```', '').strip()
        return Response(json.loads(text))
    except Exception:
        return Response(fallback)


@api_view(['POST'])
@permission_classes([IsClinicalStaff])
def outbreak_analysis(request):
    fallback = {
        "outbreakRiskLevel": "ELEVATED",
        "epidemicInsights": "Gastrointestinal cluster detected in Block 15 and 12.",
        "priorityActions": ["Chlorinate water tanks", "Inspect Cafeteria B", "Distribute ORS"],
        "projectedPeakTimeline": "Expected to plateau in 48-72 hours."
    }
    if not settings.GEMINI_API_KEY:
        return Response(fallback)

    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = f"Analyze dorm clusters and return ONLY JSON: {json.dumps(request.data.get('clusters', []))}"
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        text = response.text.replace('```json', '').replace('```', '').strip()
        return Response(json.loads(text))
    except Exception:
        return Response(fallback)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):
    return Response({
        'username': request.user.username,
        'role': request.user.role,
    })
import base64
import hashlib
import hmac
import time
from django.contrib.auth import get_user_model


@api_view(['POST'])
def sso_exchange(request):
    secret = getattr(settings, "CARESYNC_SSO_SECRET", "")
    if not secret:
        return Response({"detail": "SSO not configured"}, status=500)

    token = request.data.get("token", "")
    try:
        raw = base64.urlsafe_b64decode(token.encode()).decode()
        sid, exp, sig = raw.rsplit("|", 2)
        expected = hmac.new(secret.encode(), f"{sid}|{exp}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected) or int(exp) < int(time.time()):
            return Response({"detail": "invalid or expired token"}, status=401)
    except Exception:
        return Response({"detail": "bad token"}, status=400)

    User = get_user_model()
    user, _ = User.objects.get_or_create(
        username=f"sc-{sid}", defaults={"role": "STUDENT"}
    )

    # Ensure a Student record exists so the portal can render a health pass
    Student.objects.get_or_create(
        studentId=sid,
        defaults=dict(
            id=f"sc-{sid}",
            fullName=f"sc-{sid}",
            fullNameAmharic="",
            gender="M",
            age=20,
            department="",
            yearOfStudy=1,
            dormBlock="",
            phone="",
            emergencyContact="",
            bloodGroup="O+",
            allergies=[],
        ),
    )

    pair = CustomTokenObtainPairSerializer.get_token(user)
    return Response({
        "access": str(pair.access_token),
        "refresh": str(pair),
        "role": "STUDENT",
        "studentId": sid,
    })
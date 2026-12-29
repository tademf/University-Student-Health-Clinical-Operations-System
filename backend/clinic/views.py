from django.shortcuts import render
from rest_framework.decorators import api_view, permission_classes
from .permissions import (
    IsAdminRole,
    IsClinicalStaff,
    CanRegisterStudent,
    CanSelfTriage,
    CanManageCertificates,
    CanManageBeds,
    CanManageInventory,
    CanManageOutbreaks,
    CanManageAmbulances,
    CanViewAllClinicData,
    CanManageQueue,
    CanManageLaboratory,
    CanDispenseMedication,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import *
from .serializers import *
from django.conf import settings
from django.db import transaction
import json
import logging
from google import genai
import uuid
from django.utils import timezone

logger = logging.getLogger(__name__)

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

    if role not in {'STUDENT', 'RECEPTION'}:
        if not CanViewAllClinicData().has_permission(request, None):
            return Response(
                {"error": "You do not have permission to access all clinic data"},
                status=403
            )
    lookups = {
        'doctors': DoctorSerializer(Doctor.objects.all(), many=True).data,
        'departments': DepartmentSerializer(Department.objects.all(), many=True).data,
        'labTests': LabTestSerializer(LabTest.objects.all(), many=True).data,
        'hospitals': HospitalSerializer(Hospital.objects.all(), many=True).data,
        'diagnoses': DiagnosisPresetSerializer(
            DiagnosisPreset.objects.all(), many=True
        ).data,
    }

    if role == 'STUDENT':
        username = user.username

        if not username.startswith('sc-') or not username[3:]:
            return Response(
                {"error": "Student account is not linked"},
                status=403
            )

        sid = username[3:]
        student = Student.objects.filter(studentId=sid).first()

        if not student:
            return Response(
                {"error": "Student profile not found"},
                status=404
            )

        my_queue = QueueEntry.objects.filter(student__studentId=sid)

        return Response({
            'students': StudentSerializer([student], many=True).data,
           'queue': StudentQueueEntrySerializer(my_queue, many=True).data,
            'inventory': [],
            'beds': [],
'certificates': StudentCertificateSerializer(
    MedicalCertificate.objects.filter(studentId=sid),
    many=True
).data,
            'dormClusters': [],
            'bloodDonors': [],
            'ambulances': [],
            **lookups,
        })

    if role == 'RECEPTION':
        return Response({
            'students': ReceptionStudentSerializer(
                Student.objects.all(), many=True
            ).data,
'queue': ReceptionQueueEntrySerializer(
    QueueEntry.objects.all(), many=True
).data,
            'inventory': [],
            'beds': [],
            'certificates': [],
            'dormClusters': [],
            'bloodDonors': [],
            'ambulances': [],
            **lookups,
        })

    return Response({
        'students': StudentSerializer(
            Student.objects.all(), many=True
        ).data,
        'queue': QueueEntrySerializer(QueueEntry.objects.all(), many=True).data,
        'inventory': InventoryItemSerializer(
            InventoryItem.objects.all(), many=True
        ).data,
        'beds': WardBedSerializer(WardBed.objects.all(), many=True).data,
        'certificates': MedicalCertificateSerializer(
            MedicalCertificate.objects.all(), many=True
        ).data,
        'dormClusters': CampusOutbreakZoneSerializer(
            CampusOutbreakZone.objects.all(), many=True
        ).data,
        'bloodDonors': BloodDonorRecordSerializer(
            BloodDonorRecord.objects.all(), many=True
        ).data,
        'ambulances': AmbulanceUnitSerializer(
            AmbulanceUnit.objects.all(), many=True
        ).data,
        **lookups,
    })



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
    serializer = StudentSerializer(data=request.data)

    if serializer.is_valid():
        student = serializer.save()

        if request.user.role == 'RECEPTION':
            return Response(
                ReceptionStudentSerializer(student).data,
                status=201
            )

        return Response(
            StudentSerializer(student).data,
            status=201
        )

    return Response(serializer.errors, status=400)

@api_view(['POST'])
@permission_classes([CanSelfTriage])
def add_to_queue(request):
    role = getattr(request.user, 'role', None)

    if role == 'STUDENT':
        username = request.user.username

        if not username.startswith('sc-') or not username[3:]:
            return Response({"error": "Student account not linked"}, status=403)

        sid = username[3:]
        student_obj = Student.objects.filter(studentId=sid).first()

        if not student_obj:
            return Response({"error": "No student record for this account"}, status=403)

        allowed_fields = {
            'chiefComplaintSummary',
            'priority',
            'vitals',
        }

        invalid_fields = set(request.data.keys()) - allowed_fields

        if invalid_fields:
            return Response({
                "error": "Fields cannot be submitted during student queue creation",
                "fields": sorted(invalid_fields)
            }, status=400)

        complaint = request.data.get('chiefComplaintSummary', '')

        if not isinstance(complaint, str) or not complaint.strip():
            return Response(
                {"error": "Chief complaint is required"},
                status=400
            )

        # Students cannot assign their own clinical priority or vitals.
        priority = 'STANDARD'
        vitals = None
        queue_data = {
            "id": f"q-{uuid.uuid4().hex}",
            "ticketNumber": f"Q-{uuid.uuid4().hex[:8].upper()}",
           "student": {
    "studentId": student_obj.studentId,
    "fullName": student_obj.fullName,
    "fullNameAmharic": student_obj.fullNameAmharic,
    "department": student_obj.department,
    "yearOfStudy": student_obj.yearOfStudy,
},
            "vitals": vitals,
            "news2": None,
            "priority": priority,
            "status": "WAITING_TRIAGE",
            "chiefComplaintSummary": complaint.strip(),
            "arrivedAt": timezone.now().strftime('%H:%M'),

            "doctorRoom": None,
            "consultation": None,
            "estimatedWaitMinutes": 0,
        }

    else:
        allowed_fields = {
            'student',
            'vitals',
            'chiefComplaintSummary',
            'priority',
        }

        invalid_fields = set(request.data.keys()) - allowed_fields

        if invalid_fields:
            return Response({
                "error": "Fields cannot be submitted during queue creation",
                "fields": sorted(invalid_fields)
            }, status=400)

        student_data = request.data.get('student')

        if not isinstance(student_data, dict):
            return Response(
                {"error": "Valid student information is required"},
                status=400
            )

        student_id = student_data.get('studentId')

        if not isinstance(student_id, str) or not student_id.strip():
            return Response(
                {"error": "Student ID is required"},
                status=400
            )

        student_obj = Student.objects.filter(
            studentId=student_id.strip()
        ).first()

        if not student_obj:
            return Response(
                {"error": "Student record not found"},
                status=404
            )

        complaint = request.data.get('chiefComplaintSummary', '')
        priority = request.data.get('priority', 'STANDARD')
        vitals = request.data.get('vitals')

        if not isinstance(complaint, str) or not complaint.strip():
            return Response(
                {"error": "Chief complaint is required"},
                status=400
            )

        if not isinstance(priority, str) or priority not in {
            'STANDARD', 'URGENT', 'EMERGENCY'
        }:
            return Response(
                {"error": "Invalid priority"},
                status=400
            )

        if vitals is not None and not isinstance(vitals, dict):
            return Response(
                {"error": "Vitals must be an object"},
                status=400
            )

        if request.user.role == 'RECEPTION':
            if priority != 'STANDARD' or vitals is not None:
                return Response(
                    {"error": "Reception cannot assign clinical priority or submit vitals"},
                    status=403
                )

        queue_data = {
            "id": f"q-{uuid.uuid4().hex}",
            "ticketNumber": f"Q-{uuid.uuid4().hex[:8].upper()}",
          "student": {
    "studentId": student_obj.studentId,
    "fullName": student_obj.fullName,
    "fullNameAmharic": student_obj.fullNameAmharic,
    "department": student_obj.department,
    "yearOfStudy": student_obj.yearOfStudy,
},
            "vitals": vitals,
            "news2": None,
            "priority": priority,
            "status": "WAITING_TRIAGE",
            "chiefComplaintSummary": complaint.strip(),
            "arrivedAt": timezone.now().strftime('%H:%M'),

            "doctorRoom": None,
            "consultation": None,
            "estimatedWaitMinutes": 0,
        }

    serializer = QueueEntrySerializer(data=queue_data)

    if serializer.is_valid():
        try:
            queue_entry = serializer.save()
        except Exception:
            logger.exception(
                "QUEUE CREATION FAILED: role=%s, student_id=%s",
                role,
                student_obj.studentId
            )
            return Response(
                {"error": "Clinic visit creation failed. Check backend logs."},
                status=500
            )

        if role == 'STUDENT':
            return Response({
                'id': queue_entry.id,
                'ticketNumber': queue_entry.ticketNumber,
                'priority': queue_entry.priority,
                'status': queue_entry.status,
                'chiefComplaintSummary': queue_entry.chiefComplaintSummary,
                'arrivedAt': queue_entry.arrivedAt,
                'estimatedWaitMinutes': queue_entry.estimatedWaitMinutes,
            }, status=201)

        if role == 'RECEPTION':
            return Response(
                ReceptionQueueEntrySerializer(queue_entry).data,
                status=201
            )

        return Response(
            QueueEntrySerializer(queue_entry).data,
            status=201
        )

    return Response(serializer.errors, status=400)
def _merge_clinical_consultation(existing, submitted):
    if not isinstance(submitted, dict):
        raise ValueError("Consultation must be an object.")

    if existing is None:
        existing = {}

    if not isinstance(existing, dict):
        raise ValueError("Existing consultation data is invalid.")

    allowed_fields = {
        'id',
        'studentId',
        'encounterDate',
        'doctorName',
        'chiefComplaint',
        'historyOfPresentIllness',
        'physicalExamination',
        'provisionalDiagnosis',
        'provisionalDiagnosisAmharic',
        'treatmentPlan',
        'prescriptions',
        'labTests',
        'requiresMedicalExcuse',
        'excuseDaysRecommended',
        'medicalCertificateId',
        'admitToWard',
        'observationBedNumber',
        'referredToHospital',
        'referralDetails',
    }

    invalid_fields = set(submitted.keys()) - allowed_fields

    if invalid_fields:
        raise ValueError(
            f"Unsupported consultation fields: {', '.join(sorted(invalid_fields))}"
        )

    merged = {**existing, **submitted}

    collections = [
        {
            'field': 'labTests',
            'key': 'testCode',
            'allowed': {
                'testCode',
                'testName',
                'status',
                'resultValue',
                'normalRange',
                'flag',
                'testedAt',
                'technicianNotes',
            },
            'protected': [
                'status',
                'resultValue',
                'flag',
                'testedAt',
                'technicianNotes',
            ],
        },
        {
            'field': 'prescriptions',
            'key': 'id',
            'allowed': {
                'id',
                'medicationName',
                'dosage',
                'frequency',
                'duration',
                'instructions',
                'dispensed',
                'dispensedAt',
                'pharmacistName',
            },
            'protected': [
                'dispensed',
                'dispensedAt',
                'pharmacistName',
            ],
        },
    ]

    for config in collections:
        field = config['field']
        key_field = config['key']
        protected_fields = config['protected']
        allowed_item_fields = config['allowed']

        if field not in submitted:
            continue

        incoming_items = submitted[field]

        if not isinstance(incoming_items, list):
            raise ValueError(f"{field} must be a list.")

        existing_items = existing.get(field, [])

        if not isinstance(existing_items, list):
            raise ValueError(f"Existing {field} data is invalid.")

        existing_by_key = {}

        for old_item in existing_items:
            if not isinstance(old_item, dict):
                raise ValueError(f"Existing {field} contains invalid data.")

            item_key = old_item.get(key_field)

            if not isinstance(item_key, str) or not item_key.strip():
                raise ValueError(f"Existing {field} contains an invalid identifier.")

            if item_key in existing_by_key:
                raise ValueError(f"Duplicate existing {field} identifier.")

            existing_by_key[item_key] = old_item

        processed_keys = set()
        safe_items = []

        for item in incoming_items:
            if not isinstance(item, dict):
                raise ValueError(f"Every item in {field} must be an object.")

            invalid_item_fields = set(item.keys()) - allowed_item_fields

            if invalid_item_fields:
                raise ValueError(
                    f"Unsupported fields in {field}: "
                    f"{', '.join(sorted(invalid_item_fields))}"
                )

            item_key = item.get(key_field)

            if not isinstance(item_key, str) or not item_key.strip():
                raise ValueError(f"Every {field} item needs a valid {key_field}.")

            if item_key in processed_keys:
                raise ValueError(f"Duplicate {field} identifier: {item_key}")

            processed_keys.add(item_key)

            old_item = existing_by_key.get(item_key)

            if old_item:
                safe_item = {**old_item, **item}

                # Never allow clinical staff to overwrite laboratory
                # results or pharmacist dispensing records.
                for protected_field in protected_fields:
                    if protected_field in old_item:
                        safe_item[protected_field] = old_item[protected_field]
                    else:
                        safe_item.pop(protected_field, None)

            else:
                safe_item = dict(item)

                if field == 'labTests':
                    if safe_item.get('status') not in (None, 'PENDING'):
                        raise ValueError(
                            "New laboratory tests must start as PENDING."
                        )

                    for protected_field in (
                        'resultValue',
                        'flag',
                        'testedAt',
                        'technicianNotes',
                    ):
                        if safe_item.get(protected_field) not in (None, ''):
                            raise ValueError(
                                "New laboratory tests cannot contain results."
                            )

                    safe_item['status'] = 'PENDING'

                else:
                    if safe_item.get('dispensed') not in (None, False):
                        raise ValueError(
                            "New prescriptions cannot be marked as dispensed."
                        )

                    for protected_field in ('dispensedAt', 'pharmacistName'):
                        if safe_item.get(protected_field) not in (None, ''):
                            raise ValueError(
                                "New prescriptions cannot contain dispensing metadata."
                            )

                    safe_item['dispensed'] = False
                    safe_item['dispensedAt'] = None
                    safe_item['pharmacistName'] = None

            safe_items.append(safe_item)

        # Existing records cannot silently disappear from the consultation.
        for old_item in existing_items:
            if old_item[key_field] not in processed_keys:
                safe_items.append(old_item)

        merged[field] = safe_items

    return merged
@api_view(['PUT'])
@permission_classes([CanManageQueue])
def update_queue(request, pk):
    role = request.user.role

    reception_allowed_fields = {
        'priority',
        'status',
        'estimatedWaitMinutes',
    }

    clinical_staff_fields = {
        'vitals',
        'news2',
        'priority',
        'status',
        'doctorRoom',
        'consultation',
        'estimatedWaitMinutes',
    }

    allowed_fields = (
        reception_allowed_fields
        if role == 'RECEPTION'
        else clinical_staff_fields
    )

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "You cannot update these queue fields",
            "fields": sorted(invalid_fields)
        }, status=403)

    with transaction.atomic():
        queue_entry = (
            QueueEntry.objects
            .select_for_update()
            .filter(id=pk)
            .first()
        )

        if not queue_entry:
            return Response(
                {"error": "Queue entry not found"},
                status=404
            )

        payload = request.data.copy()

        if role != 'RECEPTION' and 'consultation' in payload:
            try:
                payload['consultation'] = _merge_clinical_consultation(
                    queue_entry.consultation,
                    payload['consultation']
                )
            except ValueError as exc:
                return Response(
                    {"error": str(exc)},
                    status=400
                )

        serializer = QueueEntrySerializer(
            queue_entry,
            data=payload,
            partial=True
        )

        if serializer.is_valid():
            queue_entry = serializer.save()

            if role == 'RECEPTION':
                return Response(
                    ReceptionQueueEntrySerializer(queue_entry).data
                )

            return Response(
                QueueEntrySerializer(queue_entry).data
            )

        return Response(serializer.errors, status=400)

@api_view(['PUT'])
@permission_classes([CanManageLaboratory])
def update_lab_result(request, pk):
    allowed_fields = {
        'testCode',
        'resultValue',
        'flag',
        'technicianNotes',
        'reason',
    }

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Invalid laboratory result fields",
            "fields": sorted(invalid_fields)
        }, status=400)

    test_code = request.data.get('testCode')
    result_value = request.data.get('resultValue')
    flag = request.data.get('flag')
    notes = request.data.get('technicianNotes', '')
    reason = request.data.get('reason', '')

    if isinstance(test_code, str):
        test_code = test_code.strip()

    if not isinstance(test_code, str) or not test_code:
        return Response(
            {"error": "Valid testCode is required"},
            status=400
        )

    if not isinstance(result_value, str) or not result_value.strip():
        return Response(
            {"error": "Result value is required"},
            status=400
        )

    if not isinstance(flag, str) or flag not in {
        'NORMAL', 'HIGH', 'LOW', 'POSITIVE', 'NEGATIVE'
    }:
        return Response(
            {"error": "Invalid laboratory result flag"},
            status=400
        )

    if not isinstance(notes, str):
        return Response(
            {"error": "Technician notes must be text"},
            status=400
        )

    if not isinstance(reason, str):
        return Response(
            {"error": "Amendment reason must be text"},
            status=400
        )

    result_value = result_value.strip()
    notes = notes.strip()
    reason = reason.strip()

    with transaction.atomic():
        queue_entry = (
            QueueEntry.objects
            .select_for_update()
            .filter(id=pk)
            .first()
        )

        if not queue_entry:
            return Response(
                {"error": "Queue entry not found"},
                status=404
            )

        consultation = queue_entry.consultation

        if not isinstance(consultation, dict):
            return Response(
                {"error": "No consultation found"},
                status=400
            )

        lab_tests = consultation.get('labTests', [])

        if not isinstance(lab_tests, list):
            return Response(
                {"error": "Invalid laboratory data"},
                status=400
            )

        matching_tests = [
            test for test in lab_tests
            if isinstance(test, dict)
            and test.get('testCode') == test_code
        ]

        if not matching_tests:
            return Response(
                {"error": "Laboratory test not found"},
                status=404
            )

        if len(matching_tests) != 1:
            return Response(
                {"error": "Ambiguous laboratory test code"},
                status=409
            )

        test = matching_tests[0]
        current_status = test.get('status')

        if current_status not in {'PENDING', 'COMPLETED'}:
            return Response(
                {"error": "Invalid laboratory test status"},
                status=409
            )

        if current_status == 'COMPLETED' and not reason:
            return Response({
                "error": "A reason is required to amend a completed result"
            }, status=400)

        tested_at = timezone.localtime().strftime('%H:%M')

        if current_status == 'COMPLETED':
            LabResultAmendment.objects.create(
                queue_entry_id=queue_entry.id,
                test_code=test_code,
                test_name=str(test.get('testName', '')),
                previous_result_value=str(
                    test.get('resultValue', '')
                ),
                previous_flag=str(test.get('flag', '')),
                previous_tested_at=str(
                    test.get('testedAt', '')
                ),
                previous_technician_notes=str(
                    test.get('technicianNotes', '')
                ),
                new_result_value=result_value,
                new_flag=flag,
                new_tested_at=tested_at,
                new_technician_notes=notes,
                reason=reason,
                amended_by=request.user,
            )

        test.update({
            'status': 'COMPLETED',
            'resultValue': result_value,
            'flag': flag,
            'testedAt': tested_at,
            'technicianNotes': notes,
        })

        consultation['labTests'] = lab_tests
        queue_entry.consultation = consultation

        all_completed = (
            len(lab_tests) > 0
            and all(
                isinstance(item, dict)
                and item.get('status') == 'COMPLETED'
                for item in lab_tests
            )
        )

        if all_completed and queue_entry.status == 'LAB_PENDING':
            queue_entry.status = 'WITH_DOCTOR'
            queue_entry.save(
                update_fields=['consultation', 'status']
            )
        else:
            queue_entry.save(
                update_fields=['consultation']
            )

    return Response({
        "message": (
            "Laboratory result amended successfully"
            if current_status == 'COMPLETED'
            else "Laboratory result saved successfully"
        ),
        "queueId": queue_entry.id,
        "testCode": test_code,
        "status": "COMPLETED",
        "amended": current_status == 'COMPLETED',
    })
@api_view(['PUT'])
@permission_classes([CanDispenseMedication])
def dispense_prescription(request, pk):
    allowed_fields = {'prescriptionId'}

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Invalid dispensing fields",
            "fields": sorted(invalid_fields)
        }, status=400)

    prescription_id = request.data.get('prescriptionId')

    if isinstance(prescription_id, str):
        prescription_id = prescription_id.strip()

    if not isinstance(prescription_id, str) or not prescription_id:
        return Response(
            {"error": "Valid prescriptionId is required"},
            status=400
        )

    with transaction.atomic():
        queue_entry = (
            QueueEntry.objects
            .select_for_update()
            .filter(id=pk)
            .first()
        )

        if not queue_entry:
            return Response(
                {"error": "Queue entry not found"},
                status=404
            )

        consultation = queue_entry.consultation

        if not isinstance(consultation, dict):
            return Response(
                {"error": "No consultation found"},
                status=400
            )

        prescriptions = consultation.get('prescriptions', [])

        if not isinstance(prescriptions, list):
            return Response(
                {"error": "Invalid prescription data"},
                status=400
            )

        matching_prescriptions = [
            rx for rx in prescriptions
            if isinstance(rx, dict)
            and rx.get('id') == prescription_id
        ]

        if not matching_prescriptions:
            return Response(
                {"error": "Prescription not found"},
                status=404
            )

        if len(matching_prescriptions) != 1:
            return Response(
                {"error": "Ambiguous prescription ID"},
                status=409
            )

        prescription = matching_prescriptions[0]

        if prescription.get('dispensed') is True:
            return Response(
                {"error": "Prescription has already been dispensed"},
                status=409
            )

        prescription.update({
            'dispensed': True,
            'dispensedAt': timezone.localtime().strftime('%H:%M'),
            'pharmacistName': (
                request.user.get_full_name()
                or request.user.username
            ),
        })

        consultation['prescriptions'] = prescriptions
        queue_entry.consultation = consultation

        all_dispensed = (
            len(prescriptions) > 0
            and all(
                isinstance(rx, dict)
                and rx.get('dispensed') is True
                for rx in prescriptions
            )
        )

        if (
            all_dispensed
            and queue_entry.status == 'PHARMACY_PENDING'
        ):
            queue_entry.status = 'DISCHARGED'
            queue_entry.save(
                update_fields=['consultation', 'status']
            )
        else:
            queue_entry.save(
                update_fields=['consultation']
            )

    return Response({
        "message": "Prescription dispensed successfully",
        "queueId": queue_entry.id,
        "prescriptionId": prescription_id,
        "dispensed": True,
    })

@api_view(['POST'])
@permission_classes([CanManageCertificates])
def add_certificate(request):
    cert_id = request.data.get('id')

    if not cert_id:
        return Response(
            {"error": "Certificate ID is required"},
            status=400
        )

    if MedicalCertificate.objects.filter(id=cert_id).exists():
        return Response(
            {"error": "Certificate already exists"},
            status=409
        )

    protected_fields = {
        'deanApproved',
        'deanApprovedAt',
        'deanName',
        'facultyDeanNotified',
    }

    # Reject protected fields only when actively set to non-default values.
    # Default/empty values are allowed and overridden server-side.
    submitted_protected = []
    for field in protected_fields:
        if field not in request.data:
            continue
        value = request.data[field]
        if field == 'deanApproved' and value in (True, 'True', 'true', '1'):
            submitted_protected.append(field)
        elif field == 'deanApprovedAt' and value not in (None, ''):
            submitted_protected.append(field)
        elif field == 'deanName' and value not in (None, ''):
            submitted_protected.append(field)
        elif field == 'facultyDeanNotified' and value in (True, 'True', 'true', '1'):
            submitted_protected.append(field)

    if submitted_protected:
        return Response({
            "error": "Approval fields cannot be set during creation",
            "fields": sorted(submitted_protected)
        }, status=400)

    certificate_data = request.data.copy()
    certificate_data['status'] = 'PENDING'

    serializer = MedicalCertificateSerializer(data=certificate_data)
    if serializer.is_valid():
        certificate = serializer.save()
        return Response(
            MedicalCertificateSerializer(certificate).data,
            status=201
        )

    return Response(serializer.errors, status=400)

@api_view(['PUT'])
@permission_classes([CanManageCertificates])
def update_certificate(request, pk):
    certificate = MedicalCertificate.objects.filter(id=pk).first()

    if not certificate:
        return Response({"error": "Certificate not found"}, status=404)

    allowed_fields = {
        'validFrom', 'validTo', 'daysGranted',
        'clinicalDiagnosis', 'clinicalDiagnosisAmharic',
        'purpose', 'purposeLabel', 'remarks',
    }

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Fields cannot be updated",
            "fields": sorted(invalid_fields)
        }, status=400)

    serializer = MedicalCertificateSerializer(
        certificate,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=400)
@api_view(['PUT'])
@permission_classes([CanManageBeds])
def update_bed(request, pk):
    bed = WardBed.objects.filter(bedNumber=pk).first()

    if not bed:
        return Response({"error": "Bed not found"}, status=404)

    allowed_fields = {'status', 'currentStudent'}

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Fields cannot be updated",
            "fields": sorted(invalid_fields)
        }, status=400)

    serializer = WardBedSerializer(
        bed,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=400)

@api_view(['PUT'])
@permission_classes([CanManageInventory])
def update_inventory(request, pk):
    item = InventoryItem.objects.filter(id=pk).first()

    if not item:
        return Response(
            {"error": "Inventory item not found"},
            status=404
        )

    allowed_fields = {
        'name',
        'category',
        'stockQuantity',
        'unit',
        'minimumThreshold',
        'batchNumber',
        'expiryDate',
        'dosageForm',
    }

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Fields cannot be updated",
            "fields": sorted(invalid_fields)
        }, status=400)

    serializer = InventoryItemSerializer(
        item,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=400)
@api_view(['PUT'])
@permission_classes([CanManageOutbreaks])
def update_dorm(request, pk):
    zone = CampusOutbreakZone.objects.filter(id=pk).first()

    if not zone:
        return Response(
            {"error": "Outbreak zone not found"},
            status=404
        )

    allowed_fields = {
        'blockName',
        'campusArea',
        'totalResidents',
        'activeCases',
        'primarySyndrome',
        'diningHallSource',
        'riskLevel',
        'sanitationDispatched',
        'waterChlorinationStatus',
        'lastInspectionDate',
    }

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Fields cannot be updated",
            "fields": sorted(invalid_fields)
        }, status=400)

    serializer = CampusOutbreakZoneSerializer(
        zone,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=400)

@api_view(['PUT'])
@permission_classes([CanManageAmbulances])
def update_ambulance(request, pk):
    ambulance = AmbulanceUnit.objects.filter(id=pk).first()

    if not ambulance:
        return Response(
            {"error": "Ambulance unit not found"},
            status=404
        )

    role = request.user.role

    if role == 'RECEPTION':
        allowed_fields = {
            'status',
            'currentMission',
        }
    else:
        allowed_fields = {
            'unitName',
            'plateNumber',
            'baseStation',
            'driverName',
            'driverPhone',
            'paramedicName',
            'status',
            'currentMission',
        }

    invalid_fields = set(request.data.keys()) - allowed_fields

    if invalid_fields:
        return Response({
            "error": "Fields cannot be updated",
            "fields": sorted(invalid_fields)
        }, status=400)

    serializer = AmbulanceUnitSerializer(
        ambulance,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=400)

# --- DYNAMIC ADMIN CRUD ENDPOINTS ---

@api_view(['POST'])
@permission_classes([IsAdminRole])
def add_generic_item(request, model_name):
    model = ADMIN_MODELS.get(model_name.lower())

    if not model:
        return Response(
            {"error": "Invalid model name"},
            status=400
        )

    serializer_map = {
        Doctor: DoctorSerializer,
        Department: DepartmentSerializer,
        LabTest: LabTestSerializer,
        Hospital: HospitalSerializer,
        DiagnosisPreset: DiagnosisPresetSerializer,
        InventoryItem: InventoryItemSerializer,
    }

    serializer_class = serializer_map.get(model)

    if not serializer_class:
        return Response(
            {"error": "Unsupported model"},
            status=400
        )

    item_id = request.data.get('id')

    if not item_id:
        return Response({"error": "ID is required"}, status=400)

    if model.objects.filter(pk=item_id).exists():
        return Response(
            {"error": "Item already exists"},
            status=409
        )

    serializer = serializer_class(data=request.data)

    if serializer.is_valid():
        serializer.save()
        return Response(
            {"status": "success", "created": True},
            status=201
        )

    return Response(serializer.errors, status=400)

@api_view(['DELETE'])
@permission_classes([IsAdminRole])
def delete_generic_item(request, model_name, pk):
    model = ADMIN_MODELS.get(model_name.lower())

    if not model:
        return Response(
            {"error": "Invalid model name"},
            status=400
        )

    item = model.objects.filter(pk=pk).first()

    if not item:
        return Response(
            {"error": "Item not found"},
            status=404
        )

    item.delete()

    return Response({'status': 'deleted'}, status=200)


@api_view(['POST'])
@permission_classes([CanViewAllClinicData])
def clinical_analysis(request):
    if not settings.GEMINI_API_KEY:
        return Response(
            {"error": "Clinical AI service is not configured"},
            status=503
        )

    try:
        data = request.data

        if not isinstance(data, dict) or not data:
            return Response(
                {"error": "A valid clinical case object is required"},
                status=400
            )

        if len(json.dumps(data, default=str)) > 20000:
            return Response(
                {"error": "Clinical case data is too large"},
                status=413
            )

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = (
            "Analyze this clinical case for decision support. "
            "Return ONLY valid JSON. Do not invent patient information. "
            "A qualified clinician must verify all findings.\n"
            f"{json.dumps(data)}"
        )

        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )

        if not response.text:
            return Response(
                {"error": "AI returned an empty response"},
                status=502
            )

        result_text = response.text.replace('```json', '').replace('```', '').strip()
        result = json.loads(result_text)

        if not isinstance(result, dict):
            return Response(
                {"error": "AI returned an invalid response format"},
                status=502
            )

        return Response(result)

    except json.JSONDecodeError:
        return Response(
            {"error": "AI returned invalid JSON"},
            status=502
        )
    except Exception:
        return Response(
            {"error": "Clinical AI service is temporarily unavailable"},
            status=503
        )



@api_view(['POST'])
@permission_classes([CanManageOutbreaks])
def outbreak_analysis(request):
    if not settings.GEMINI_API_KEY:
        return Response(
            {"error": "Outbreak AI service is not configured"},
            status=503
        )

    try:
        clusters = request.data.get('clusters')

        if not isinstance(clusters, list) or not clusters:
            return Response(
                {"error": "A non-empty clusters list is required"},
                status=400
            )

        if len(clusters) > 100:
            return Response(
                {"error": "Too many outbreak clusters"},
                status=400
            )

        if len(json.dumps(clusters, default=str)) > 20000:
            return Response(
                {"error": "Outbreak data is too large"},
                status=413
            )

        if not all(isinstance(cluster, dict) for cluster in clusters):
            return Response(
                {"error": "Each outbreak cluster must be an object"},
                status=400
            )

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = (
            "Analyze these campus outbreak data for decision support. "
            "Return ONLY valid JSON. Do not invent outbreak statistics. "
            "Public health staff must verify all findings.\n"
            f"{json.dumps(clusters)}"
        )

        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )

        if not response.text:
            return Response(
                {"error": "AI returned an empty response"},
                status=502
            )

        result_text = response.text.replace('```json', '').replace('```', '').strip()
        result = json.loads(result_text)

        if not isinstance(result, dict):
            return Response(
                {"error": "AI returned an invalid response format"},
                status=502
            )

        return Response(result)

    except json.JSONDecodeError:
        return Response(
            {"error": "AI returned invalid JSON"},
            status=502
        )
    except Exception:
        return Response(
            {"error": "Outbreak AI service is temporarily unavailable"},
            status=503
        )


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
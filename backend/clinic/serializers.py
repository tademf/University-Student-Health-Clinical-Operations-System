from rest_framework import serializers
from .models import *
import uuid
class StudentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Student
        fields = [
            'id',
            'studentId',
            'fullName',
            'fullNameAmharic',
            'gender',
            'age',
            'department',
            'yearOfStudy',
            'dormBlock',
            'phone',
            'emergencyContact',
            'bloodGroup',
            'allergies',
        ]
        read_only_fields = ['id']

    def create(self, validated_data):
        validated_data['id'] = str(uuid.uuid4())
        return super().create(validated_data)
class ReceptionStudentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Student
        fields = [
            'id',
            'studentId',
            'fullName',
            'fullNameAmharic',
            'gender',
            'department',
            'yearOfStudy',
            'dormBlock',
        ]
        read_only_fields = ['id']
class QueueEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = QueueEntry
        fields = '__all__'


class StudentQueueEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = QueueEntry
        fields = [
            'id',
            'ticketNumber',
            'priority',
            'status',
            'chiefComplaintSummary',
            'arrivedAt',
            'estimatedWaitMinutes',
        ]


class ReceptionQueueEntrySerializer(serializers.ModelSerializer):
    student = serializers.SerializerMethodField()

    class Meta:
        model = QueueEntry
        fields = [
            'id',
            'ticketNumber',
            'student',
            'priority',
            'status',
            'arrivedAt',
            'estimatedWaitMinutes',
        ]

    def get_student(self, obj):
        student = obj.student

        if not isinstance(student, dict):
            return {}

        allowed_fields = [
            'studentId',
            'fullName',
            'fullNameAmharic',
            'department',
            'yearOfStudy',
        ]

        return {
            field: student[field]
            for field in allowed_fields
            if field in student
        }
class InventoryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = '__all__'

class WardBedSerializer(serializers.ModelSerializer):
    class Meta:
        model = WardBed
        fields = '__all__'

class MedicalCertificateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MedicalCertificate
        fields = [
            'id',
            'certificateNumber',
            'studentId',
            'studentName',
            'department',
            'yearOfStudy',
            'issueDate',
            'validFrom',
            'validTo',
            'daysGranted',
            'clinicalDiagnosis',
            'clinicalDiagnosisAmharic',
            'purpose',
            'purposeLabel',
            'doctorName',
            'doctorTitle',
            'doctorLicenseNo',
            'facultyDeanNotified',
            'deanApproved',
            'deanApprovedAt',
            'deanName',
            'qrVerificationCode',
            'status',
            'remarks',
        ]

class StudentCertificateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MedicalCertificate
        fields = [
            'id',
            'certificateNumber',
            'studentId',
            'studentName',
            'department',
            'yearOfStudy',
            'issueDate',
            'validFrom',
            'validTo',
            'daysGranted',
            'purpose',
            'purposeLabel',
            'doctorName',
            'doctorTitle',
            'status',
            'qrVerificationCode',
        ]


class CampusOutbreakZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = CampusOutbreakZone
        fields = '__all__'

class BloodDonorRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = BloodDonorRecord
        fields = '__all__'

class AmbulanceUnitSerializer(serializers.ModelSerializer):
    class Meta:
        model = AmbulanceUnit
        fields = [
            'id',
            'unitName',
            'plateNumber',
            'baseStation',
            'driverName',
            'driverPhone',
            'paramedicName',
            'status',
            'currentMission',
        ]

# --- DYNAMIC SERIALIZERS ---

class DoctorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Doctor
        fields = '__all__'

class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = '__all__'

class LabTestSerializer(serializers.ModelSerializer):
    class Meta:
        model = LabTest
        fields = '__all__'

class HospitalSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hospital
        fields = '__all__'

class DiagnosisPresetSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiagnosisPreset
        fields = '__all__'
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        token['username'] = user.username
        return token
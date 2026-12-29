from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status

from clinic.models import (
    Student, QueueEntry, InventoryItem, WardBed,
    MedicalCertificate, AmbulanceUnit, CampusOutbreakZone,
)

User = get_user_model()


def make_user(username, role, password='testpass123'):
    return User.objects.create_user(
        username=username, role=role, password=password
    )


class BaseSecurityTest(TestCase):
    """Base class with users, test data, and authenticated clients per role."""

    def setUp(self):
        # Users
        self.admin = make_user('admin1', 'ADMIN')
        self.doctor = make_user('doctor1', 'DOCTOR')
        self.nurse = make_user('nurse1', 'NURSE')
        self.pharmacist = make_user('pharm1', 'PHARMACIST')
        self.lab_tech = make_user('lab1', 'LAB_TECH')
        self.reception = make_user('rec1', 'RECEPTION')
        self.student1 = make_user('sc-STU001', 'STUDENT')
        self.student2 = make_user('sc-STU002', 'STUDENT')

        # Client per role
        self.clients = {
            'ADMIN': APIClient(),
            'DOCTOR': APIClient(),
            'NURSE': APIClient(),
            'PHARMACIST': APIClient(),
            'LAB_TECH': APIClient(),
            'RECEPTION': APIClient(),
            'STUDENT1': APIClient(),
            'STUDENT2': APIClient(),
            None: APIClient(),
        }
        self.clients['ADMIN'].force_authenticate(user=self.admin)
        self.clients['DOCTOR'].force_authenticate(user=self.doctor)
        self.clients['NURSE'].force_authenticate(user=self.nurse)
        self.clients['PHARMACIST'].force_authenticate(user=self.pharmacist)
        self.clients['LAB_TECH'].force_authenticate(user=self.lab_tech)
        self.clients['RECEPTION'].force_authenticate(user=self.reception)
        self.clients['STUDENT1'].force_authenticate(user=self.student1)
        self.clients['STUDENT2'].force_authenticate(user=self.student2)

        # Test data
        self.student_obj1 = Student.objects.create(
            id='stu-1', studentId='STU001', fullName='Student One',
            gender='M', age=20, department='CS', yearOfStudy=1,
            dormBlock='A', phone='123456', emergencyContact='111',
            bloodGroup='O+', allergies=[]
        )
        self.student_obj2 = Student.objects.create(
            id='stu-2', studentId='STU002', fullName='Student Two',
            gender='F', age=21, department='EE', yearOfStudy=2,
            dormBlock='B', phone='789012', emergencyContact='222',
            bloodGroup='A+', allergies=[]
        )

        self.queue_entry_stu1 = QueueEntry.objects.create(
            id='q-1', ticketNumber='Q-001',
            student={'studentId': 'STU001', 'fullName': 'Student One'},
            priority='STANDARD', status='WAITING_TRIAGE',
            chiefComplaintSummary='Headache', arrivedAt='2026-01-01T00:00:00Z',
            estimatedWaitMinutes=0
        )
        self.queue_entry_stu2 = QueueEntry.objects.create(
            id='q-2', ticketNumber='Q-002',
            student={'studentId': 'STU002', 'fullName': 'Student Two'},
            priority='URGENT', status='TRIAGED',
            chiefComplaintSummary='Fever', arrivedAt='2026-01-01T00:05:00Z',
            estimatedWaitMinutes=5
        )

        self.ambulance = AmbulanceUnit.objects.create(
            id='amb-1', unitName='Ambulance 1', plateNumber='PLT-001',
            baseStation='Main', driverName='Driver One',
            driverPhone='555-0001', paramedicName='Medic One',
            status='STATIONED_READY', currentMission=None
        )

        self.inventory_item = InventoryItem.objects.create(
            id='inv-1', name='Bandages', category='Medical',
            stockQuantity=100, unit='pcs', minimumThreshold=10,
            batchNumber='B001', expiryDate='2027-01-01', dosageForm='strip'
        )

        self.bed = WardBed.objects.create(
            bedNumber=1, status='VACANT', currentStudent=None
        )

        self.certificate = MedicalCertificate.objects.create(
            id='cert-1', certificateNumber='CERT-001', studentId='STU001',
            studentName='Student One', department='CS', yearOfStudy=1,
            issueDate='2026-01-01', validFrom='2026-01-01', validTo='2026-01-07',
            daysGranted=3, clinicalDiagnosis='Headache', clinicalDiagnosisAmharic='',
            purpose='Exam excuse', purposeLabel='Exam Excuse',
            doctorName='Dr. Test', doctorTitle='MD', doctorLicenseNo='LIC-001',
            facultyDeanNotified=False, deanApproved=False, deanApprovedAt=None,
            deanName=None, qrVerificationCode='VERIFY-123', status='ACTIVE',
            remarks=None
        )

        self.outbreak_zone = CampusOutbreakZone.objects.create(
            id='zone-1', blockName='Block A', campusArea='North',
            totalResidents=100, activeCases=5, primarySyndrome='Flu',
            diningHallSource='Hall 1', riskLevel='ELEVATED',
            sanitationDispatched=False, waterChlorinationStatus='VERIFIED_SAFE',
            lastInspectionDate='2026-01-01'
        )


class GetAllDataRoleTests(BaseSecurityTest):
    """Test /api/data/ role-based scoping."""

    def test_student_sees_only_own_records(self):
        response = self.clients['STUDENT1'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        students = data.get('students', [])
        self.assertEqual(len(students), 1)
        self.assertEqual(students[0]['studentId'], 'STU001')
        queue = data.get('queue', [])
        self.assertEqual(len(queue), 1)
        self.assertEqual(queue[0]['ticketNumber'], 'Q-001')
        # Sensitive collections empty for students
        self.assertEqual(data['inventory'], [])
        self.assertEqual(data['beds'], [])
        self.assertEqual(data['ambulances'], [])
        self.assertEqual(data['dormClusters'], [])
        self.assertEqual(data['bloodDonors'], [])

    def test_student_cannot_see_other_student_records(self):
        response = self.clients['STUDENT2'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        students = data.get('students', [])
        self.assertEqual(len(students), 1)
        self.assertEqual(students[0]['studentId'], 'STU002')
        queue = data.get('queue', [])
        self.assertEqual(len(queue), 1)
        self.assertEqual(queue[0]['ticketNumber'], 'Q-002')
        # No STU001 data
        ticket_numbers = [q['ticketNumber'] for q in queue]
        self.assertNotIn('Q-001', ticket_numbers)

    def test_student_account_not_linked_returns_403(self):
        unlinked = make_user('plainuser', 'STUDENT')
        client = APIClient()
        client.force_authenticate(user=unlinked)
        response = client.get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_reception_sees_limited_student_fields(self):
        response = self.clients['RECEPTION'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        students = data.get('students', [])
        self.assertEqual(len(students), 2)
        # ReceptionStudentSerializer exposes limited fields only
        student = students[0]
        self.assertIn('studentId', student)
        self.assertIn('fullName', student)
        self.assertIn('department', student)
        self.assertNotIn('phone', student)
        self.assertNotIn('emergencyContact', student)
        self.assertNotIn('bloodGroup', student)
        self.assertNotIn('allergies', student)
        # Ambulances empty for reception
        self.assertEqual(data['ambulances'], [])

    def test_admin_sees_full_data_including_ambulances(self):
        response = self.clients['ADMIN'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        ambulances = data.get('ambulances', [])
        self.assertEqual(len(ambulances), 1)
        self.assertEqual(ambulances[0]['id'], 'amb-1')
        self.assertIn('driverPhone', ambulances[0])
        self.assertIn('driverName', ambulances[0])

    def test_doctor_sees_full_data(self):
        response = self.clients['DOCTOR'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(len(data.get('ambulances', [])), 1)
        self.assertEqual(len(data.get('students', [])), 2)

    def test_nurse_sees_full_data(self):
        response = self.clients['NURSE'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(len(data.get('ambulances', [])), 1)

    def test_pharmacist_cannot_access_all_clinic_data(self):
        response = self.clients['PHARMACIST'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_lab_tech_cannot_access_all_clinic_data(self):
        response = self.clients['LAB_TECH'].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_cannot_access_data(self):
        response = self.clients[None].get('/api/data/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class StudentQueueOwnershipTests(BaseSecurityTest):
    """Test student self-triage creates only own tickets."""

    def test_student_creates_own_queue_entry(self):
        response = self.clients['STUDENT1'].post('/api/queue/', {
            'chiefComplaintSummary': 'Stomach pain',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data['priority'], 'STANDARD')
        self.assertEqual(data['status'], 'WAITING_TRIAGE')
        self.assertEqual(data['chiefComplaintSummary'], 'Stomach pain')
        # Student cannot set priority or vitals
        self.assertNotEqual(data['priority'], 'EMERGENCY')

    def test_student_cannot_submit_restricted_fields(self):
        response = self.clients['STUDENT1'].post('/api/queue/', {
            'chiefComplaintSummary': 'Pain',
            'priority': 'EMERGENCY',
            'vitals': {'heartRate': 100},
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data['priority'], 'STANDARD')

    def test_student_cannot_create_ticket_for_other_student(self):
        # Student branch forces own student regardless of input
        response = self.clients['STUDENT1'].post('/api/queue/', {
            'chiefComplaintSummary': 'Pain',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.json()
        self.assertEqual(data['id'].startswith('q-'), True)
        # Verify the ticket belongs to STU001 via data endpoint
        data_response = self.clients['STUDENT1'].get('/api/data/')
        queue = data_response.json()['queue']
        ticket_ids = [q['id'] for q in queue]
        self.assertIn(data['id'], ticket_ids)

    def test_unauthenticated_cannot_post_queue(self):
        response = self.clients[None].post('/api/queue/', {})
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class AddStudentRoleTests(BaseSecurityTest):
    """Test /api/students/ role-based access."""

    student_payload = {
        'studentId': 'STU999', 'fullName': 'New Student',
        'gender': 'F', 'age': 19, 'department': 'IT',
        'yearOfStudy': 1, 'dormBlock': 'C', 'phone': '999',
        'emergencyContact': '888', 'bloodGroup': 'B+', 'allergies': [],
    }

    def test_admin_can_create_student(self):
        response = self.clients['ADMIN'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_reception_can_create_student(self):
        response = self.clients['RECEPTION'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_nurse_can_create_student(self):
        response = self.clients['NURSE'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_doctor_cannot_create_student(self):
        response = self.clients['DOCTOR'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_create_student(self):
        response = self.clients['STUDENT1'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pharmacist_cannot_create_student(self):
        response = self.clients['PHARMACIST'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_lab_tech_cannot_create_student(self):
        response = self.clients['LAB_TECH'].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_cannot_create_student(self):
        response = self.clients[None].post('/api/students/', self.student_payload)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class UpdateQueueRoleTests(BaseSecurityTest):
    """Test /api/queue/<pk>/ field-level permissions."""

    def test_reception_can_update_priority_status_wait(self):
        response = self.clients['RECEPTION'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'priority': 'URGENT',
            'status': 'TRIAGED',
            'estimatedWaitMinutes': 10,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_reception_cannot_update_clinical_fields(self):
        response = self.clients['RECEPTION'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'vitals': {'heartRate': 100},
            'doctorRoom': 'Room 1',
            'consultation': {},
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('fields', response.json())

    def test_doctor_can_update_clinical_fields(self):
        response = self.clients['DOCTOR'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'vitals': {'heartRate': 100},
            'doctorRoom': 'Room 1',
            'status': 'WITH_DOCTOR',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nurse_can_update_clinical_fields(self):
        response = self.clients['NURSE'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'vitals': {'heartRate': 100},
            'status': 'WITH_DOCTOR',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_pharmacist_cannot_update_queue(self):
        response = self.clients['PHARMACIST'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'status': 'DISCHARGED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_update_queue(self):
        response = self.clients['STUDENT1'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'status': 'DISCHARGED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_cannot_update_queue(self):
        response = self.clients[None].put(f'/api/queue/{self.queue_entry_stu1.id}/', {})
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class AmbulanceRoleTests(BaseSecurityTest):
    """Test ambulance view and restricted update for Reception."""

    def test_reception_can_update_ambulance_status_and_mission(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'status': 'DISPATCHED_TO_DORM',
            'currentMission': {
                'studentName': 'Student One',
                'studentId': 'STU001',
                'pickupLocation': 'Campus Health Center',
                'destinationHospital': 'Main Hospital',
                'chiefCondition': 'Emergency',
                'departedAt': '2026-01-01T00:00:00Z',
                'estimatedArrival': 'In 45 Mins',
            },
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_reception_cannot_modify_driver_phone(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'driverPhone': '555-9999',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_reception_cannot_modify_driver_name(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'driverName': 'New Driver',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_reception_cannot_modify_plate_number(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'plateNumber': 'PLT-999',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_reception_cannot_modify_unit_name(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'unitName': 'New Unit',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_reception_cannot_modify_base_station(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'baseStation': 'New Base',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_reception_cannot_modify_paramedic_name(self):
        response = self.clients['RECEPTION'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'paramedicName': 'New Medic',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_admin_can_modify_ambulance_driver_fields(self):
        response = self.clients['ADMIN'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'driverPhone': '555-9999',
            'driverName': 'New Driver',
            'plateNumber': 'PLT-999',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nurse_can_modify_ambulance_driver_fields(self):
        response = self.clients['NURSE'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'driverPhone': '555-9999',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_doctor_cannot_update_ambulance(self):
        response = self.clients['DOCTOR'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'status': 'DISPATCHED_TO_DORM',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_update_ambulance(self):
        response = self.clients['STUDENT1'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'status': 'DISPATCHED_TO_DORM',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pharmacist_cannot_update_ambulance(self):
        response = self.clients['PHARMACIST'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'status': 'DISPATCHED_TO_DORM',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class InventoryRoleTests(BaseSecurityTest):
    """Test pharmacist inventory permissions."""

    def test_pharmacist_can_update_inventory(self):
        response = self.clients['PHARMACIST'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 90,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_admin_can_update_inventory(self):
        response = self.clients['ADMIN'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_doctor_cannot_update_inventory(self):
        response = self.clients['DOCTOR'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_nurse_cannot_update_inventory(self):
        response = self.clients['NURSE'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_update_inventory(self):
        response = self.clients['STUDENT1'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_reception_cannot_update_inventory(self):
        response = self.clients['RECEPTION'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_lab_tech_cannot_update_inventory(self):
        response = self.clients['LAB_TECH'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 50,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class CertificateRoleTests(BaseSecurityTest):
    """Test certificate management permissions."""

    cert_payload = {
        'id': 'cert-new', 'certificateNumber': 'CERT-NEW', 'studentId': 'STU001',
        'studentName': 'Student One', 'department': 'CS', 'yearOfStudy': 1,
        'issueDate': '2026-01-01', 'validFrom': '2026-01-01', 'validTo': '2026-01-07',
        'daysGranted': 2, 'clinicalDiagnosis': 'Cold',
        'clinicalDiagnosisAmharic': '', 'purpose': 'Exam excuse',
        'purposeLabel': 'Exam Excuse', 'doctorName': 'Dr. Test', 'doctorTitle': 'MD',
        'doctorLicenseNo': 'LIC-002', 'facultyDeanNotified': False,
        'deanApproved': False, 'deanApprovedAt': '', 'deanName': '',
        'qrVerificationCode': 'VERIFY-NEW', 'status': 'ACTIVE', 'remarks': '',
    }

    def test_doctor_can_create_certificate(self):
        response = self.clients['DOCTOR'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_admin_can_create_certificate(self):
        response = self.clients['ADMIN'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_nurse_cannot_create_certificate(self):
        response = self.clients['NURSE'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_create_certificate(self):
        response = self.clients['STUDENT1'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_reception_cannot_create_certificate(self):
        response = self.clients['RECEPTION'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_pharmacist_cannot_create_certificate(self):
        response = self.clients['PHARMACIST'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_lab_tech_cannot_create_certificate(self):
        response = self.clients['LAB_TECH'].post('/api/certificates/', self.cert_payload)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_doctor_can_update_certificate(self):
        response = self.clients['DOCTOR'].put(f'/api/certificates/{self.certificate.id}/', {
            'remarks': 'Updated remarks',
            'validFrom': '2026-01-02',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_cannot_set_dean_fields_on_create(self):
        payload = dict(self.cert_payload)
        payload['deanApproved'] = True
        response = self.clients['DOCTOR'].post('/api/certificates/', payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())


class BedRoleTests(BaseSecurityTest):
    """Test bed management permissions."""

    def test_doctor_can_update_bed(self):
        response = self.clients['DOCTOR'].put(f'/api/beds/{self.bed.bedNumber}/', {
            'status': 'OCCUPIED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nurse_can_update_bed(self):
        response = self.clients['NURSE'].put(f'/api/beds/{self.bed.bedNumber}/', {
            'status': 'OCCUPIED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_admin_can_update_bed(self):
        response = self.clients['ADMIN'].put(f'/api/beds/{self.bed.bedNumber}/', {
            'status': 'OCCUPIED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_pharmacist_cannot_update_bed(self):
        response = self.clients['PHARMACIST'].put(f'/api/beds/{self.bed.bedNumber}/', {
            'status': 'OCCUPIED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_update_bed(self):
        response = self.clients['STUDENT1'].put(f'/api/beds/{self.bed.bedNumber}/', {
            'status': 'OCCUPIED',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class OutbreakRoleTests(BaseSecurityTest):
    """Test outbreak zone management permissions."""

    def test_doctor_can_update_outbreak(self):
        response = self.clients['DOCTOR'].put(f'/api/dorms/{self.outbreak_zone.id}/', {
            'riskLevel': 'OUTBREAK_ALERT',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nurse_can_update_outbreak(self):
        response = self.clients['NURSE'].put(f'/api/dorms/{self.outbreak_zone.id}/', {
            'riskLevel': 'OUTBREAK_ALERT',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_admin_can_update_outbreak(self):
        response = self.clients['ADMIN'].put(f'/api/dorms/{self.outbreak_zone.id}/', {
            'riskLevel': 'OUTBREAK_ALERT',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_pharmacist_cannot_update_outbreak(self):
        response = self.clients['PHARMACIST'].put(f'/api/dorms/{self.outbreak_zone.id}/', {
            'riskLevel': 'OUTBREAK_ALERT',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_update_outbreak(self):
        response = self.clients['STUDENT1'].put(f'/api/dorms/{self.outbreak_zone.id}/', {
            'riskLevel': 'OUTBREAK_ALERT',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class AdminDynamicCRUDTests(BaseSecurityTest):
    """Test admin-only dynamic CRUD endpoints."""

    def test_admin_can_create_lookup_item(self):
        response = self.clients['ADMIN'].post('/api/admin/generic/doctors/', {
            'id': 'doc-99', 'name': 'Dr. Test', 'title': 'MD',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_admin_can_delete_lookup_item(self):
        self.clients['ADMIN'].post('/api/admin/generic/doctors/', {
            'id': 'doc-99', 'name': 'Dr. Test', 'title': 'MD',
        }, format='json')
        response = self.clients['ADMIN'].delete('/api/admin/generic/doctors/doc-99/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_nurse_cannot_create_lookup_item(self):
        response = self.clients['NURSE'].post('/api/admin/generic/doctors/', {
            'id': 'doc-98', 'name': 'Dr. X', 'title': 'MD',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_cannot_delete_lookup_item(self):
        response = self.clients['STUDENT1'].delete('/api/admin/generic/doctors/doc-99/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class AIEndpointRoleTests(BaseSecurityTest):
    """Test AI endpoint permissions."""

    def test_doctor_can_access_clinical_analysis(self):
        response = self.clients['DOCTOR'].post('/api/ai/clinical-analysis/', {})
        # GEMINI_API_KEY may be set; empty data -> 400, not configured -> 503
        self.assertIn(response.status_code, (status.HTTP_503_SERVICE_UNAVAILABLE, status.HTTP_200_OK, status.HTTP_400_BAD_REQUEST))

    def test_student_cannot_access_clinical_analysis(self):
        response = self.clients['STUDENT1'].post('/api/ai/clinical-analysis/', {})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_nurse_can_access_outbreak_analysis(self):
        response = self.clients['NURSE'].post('/api/ai/outbreak-analysis/', {'clusters': []})
        self.assertIn(response.status_code, (status.HTTP_503_SERVICE_UNAVAILABLE, status.HTTP_200_OK, status.HTTP_400_BAD_REQUEST))

    def test_student_cannot_access_outbreak_analysis(self):
        response = self.clients['STUDENT1'].post('/api/ai/outbreak-analysis/', {'clusters': []})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class MeAndSSOTests(BaseSecurityTest):
    """Test /api/me/ and SSO exchange."""

    def test_authenticated_user_can_access_me(self):
        response = self.clients['STUDENT1'].get('/api/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['username'], 'sc-STU001')
        self.assertEqual(data['role'], 'STUDENT')

    def test_unauthenticated_cannot_access_me(self):
        response = self.clients[None].get('/api/me/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_sso_exchange_allows_unauthenticated(self):
        response = self.clients[None].post('/api/sso/exchange/', {'token': 'invalid'})
        # SSO not configured or bad token -> 400/500, not 401/403 (no permission class)
        self.assertIn(response.status_code, (status.HTTP_400_BAD_REQUEST, status.HTTP_500_INTERNAL_SERVER_ERROR))


class UnauthorizedFieldInjectionTests(BaseSecurityTest):
    """Test that unauthorized fields are rejected on write endpoints."""

    def test_queue_update_rejects_unauthorized_fields(self):
        response = self.clients['DOCTOR'].put(f'/api/queue/{self.queue_entry_stu1.id}/', {
            'vitals': {'heartRate': 100},
            'injected_field': 'malicious',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('fields', response.json())

    def test_certificate_update_rejects_unauthorized_fields(self):
        response = self.clients['DOCTOR'].put(f'/api/certificates/{self.certificate.id}/', {
            'remarks': 'OK',
            'deanApproved': True,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_inventory_update_rejects_unauthorized_fields(self):
        response = self.clients['PHARMACIST'].put(f'/api/inventory/{self.inventory_item.id}/', {
            'stockQuantity': 90,
            'fakeField': 'malicious',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_ambulance_update_rejects_unauthorized_fields(self):
        response = self.clients['ADMIN'].put(f'/api/ambulances/{self.ambulance.id}/', {
            'status': 'DISPATCHED_TO_DORM',
            'injectedField': 'malicious',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())

    def test_student_queue_creation_rejects_unauthorized_fields(self):
        response = self.clients['STUDENT1'].post('/api/queue/', {
            'chiefComplaintSummary': 'Pain',
            'studentId': 'STU002',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fields', response.json())


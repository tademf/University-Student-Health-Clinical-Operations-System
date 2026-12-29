
from rest_framework.permissions import BasePermission


class RolePermission(BasePermission):
    allowed_roles = set()

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) in self.allowed_roles
        )


class IsAdminRole(RolePermission):
    allowed_roles = {'ADMIN'}


class CanViewAllClinicData(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
        'NURSE',
        'PHARMACIST',
        'LAB_TECH',
    }

class IsClinicalStaff(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
        'NURSE',
        'PHARMACIST',
        'LAB_TECH',
    }


class CanRegisterStudent(RolePermission):
    allowed_roles = {
        'ADMIN',
        'RECEPTION',
    }


class CanManageQueue(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
        'NURSE',
        'RECEPTION',
    }


class CanSelfTriage(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
        'NURSE',
        'RECEPTION',
        'STUDENT',
    }


class CanManageCertificates(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
    }


class CanManageInventory(RolePermission):
    allowed_roles = {
        'ADMIN',
        'PHARMACIST',
    }


class CanManageLaboratory(RolePermission):
    allowed_roles = {
        'ADMIN',
        'LAB_TECH',
    }


class CanDispenseMedication(RolePermission):
    allowed_roles = {
        'ADMIN',
        'PHARMACIST',
    }


class CanManageOutbreaks(RolePermission):
    allowed_roles = {
        'ADMIN',
        'NURSE',
        'DOCTOR',
    }


class CanManageAmbulances(RolePermission):
    allowed_roles = {
        'ADMIN',
        'RECEPTION',
        'NURSE',
    }
class CanManageBeds(RolePermission):
    allowed_roles = {
        'ADMIN',
        'DOCTOR',
        'NURSE',
    }
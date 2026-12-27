from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Only users with role=ADMIN."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) == 'ADMIN'
        )


class IsClinicalStaff(BasePermission):
    """Any authenticated staff role (not STUDENT)."""

    STAFF_ROLES = {'ADMIN', 'DOCTOR', 'NURSE', 'PHARMACIST', 'LAB_TECH', 'RECEPTION'}

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) in self.STAFF_ROLES
        )


class CanRegisterStudent(BasePermission):
    """Only ADMIN, RECEPTION, and NURSE can register students."""

    ALLOWED = {'ADMIN', 'RECEPTION', 'NURSE'}

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) in self.ALLOWED
        )


class CanSelfTriage(BasePermission):
    """STUDENT can self-check-in; clinical staff can add anyone."""

    ALLOWED = {'ADMIN', 'RECEPTION', 'NURSE', 'DOCTOR', 'STUDENT'}

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) in self.ALLOWED
        )
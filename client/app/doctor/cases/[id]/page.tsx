'use client';

import { useParams } from 'next/navigation';
import { StaffCaseDetail } from '../../../../components/StaffCaseDetail';
import { RoleGuard } from '../../../../lib/session';

export default function DoctorCasePage() {
  const { id } = useParams<{ id: string }>();
  return <RoleGuard allowedRole="DOCTOR"><StaffCaseDetail key={id} id={id} role="DOCTOR" /></RoleGuard>;
}

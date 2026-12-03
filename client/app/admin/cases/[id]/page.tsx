'use client';

import { useParams } from 'next/navigation';
import { StaffCaseDetail } from '../../../../components/StaffCaseDetail';
import { RoleGuard } from '../../../../lib/session';

export default function AdminCasePage() {
  const { id } = useParams<{ id: string }>();
  return <RoleGuard allowedRole="ADMIN"><StaffCaseDetail key={id} id={id} role="ADMIN" /></RoleGuard>;
}

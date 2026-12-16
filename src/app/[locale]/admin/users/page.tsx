import { requireAdmin } from "@/lib/auth-guards";
import { getUsersAppRoles } from "@/lib/services/user-roles";
import { listUsers } from "@/lib/services/users";
import { Role } from "@/lib/types/roles";

import UsersClient from "./UsersClient";

export default async function AdminUsersPage() {
  await requireAdmin();
  const usersRaw = await listUsers();

  const userIds = usersRaw.map((u) => u.id);
  const appRolesMap = await getUsersAppRoles(userIds);

  const users = usersRaw.map((user) => ({
    id: user.id,
    name: user.name,
    username: user.username || "",
    email: user.email,
    role: user.role || Role.USER,
    appRoles: appRolesMap.get(user.id) ?? [],
    createdAt: user.createdAt ? new Date(user.createdAt) : undefined,
    updatedAt: user.updatedAt ? new Date(user.updatedAt) : undefined,
    image: user.image,
  }));

  return <UsersClient initialUsers={users} />;
}

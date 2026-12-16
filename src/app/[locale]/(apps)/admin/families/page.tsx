import { requireAdmin } from "@/lib/auth-guards";
import { listUsers } from "@/lib/services/users";
import { getFamilyWithMembers, listFamilies } from "@/lib/services/wellness/families";

import FamiliesClient from "./FamiliesClient";

export default async function AdminFamiliesPage() {
  await requireAdmin();
  const allUsers = (await listUsers()).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
  }));

  const familiesRaw = await listFamilies();
  const families = await Promise.all(
    familiesRaw.map(async (f) => {
      const withMembers = await getFamilyWithMembers(f.id);
      return { id: f.id, name: f.name, members: withMembers?.members ?? [] };
    })
  );

  return <FamiliesClient initialFamilies={families} allUsers={allUsers} />;
}

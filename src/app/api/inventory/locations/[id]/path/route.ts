import { NextResponse } from "next/server";

import { getLocationPath } from "@/lib/services/inventory";
import { getSession } from "@/lib/session";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const path = await getLocationPath(id, session.user.id);
    return NextResponse.json(path);
  } catch (error) {
    console.error("Error fetching location path:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

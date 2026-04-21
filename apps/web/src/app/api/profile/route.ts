import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const fullName = (formData.get("fullName") as string) || null;
    const phone = (formData.get("phone") as string) || null;
    const baseCvText = formData.get("baseCvText") as string;
    const skillsString = formData.get("skills") as string;
    const experience = formData.get("experience") as string;

    const skills = skillsString
      ? skillsString.split(",").map((s) => s.trim()).filter((s) => s !== "")
      : [];

    await prisma.profile.upsert({
      where: { userId: session.user.id },
      update: { fullName, phone, baseCvText, skills, experience },
      create: { userId: session.user.id, fullName, phone, baseCvText, skills, experience },
    });

    // Redirect back to the profile page with a success message (or just redirect)
    const url = new URL(req.url);
    url.pathname = "/dashboard/profile";
    url.searchParams.set("success", "true");
    
    return NextResponse.redirect(url, { status: 303 });
  } catch (error) {
    console.error("Profile update error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

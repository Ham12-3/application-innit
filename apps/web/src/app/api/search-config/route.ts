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
    
    // 1. Process existing updates
    // This is a simple implementation: loop through all possible indices
    // In a real app, you'd probably use a more robust way to send dynamic lists
    for (let i = 0; i < 20; i++) {
      const id = formData.get(`id_${i}`) as string;
      const query = formData.get(`query_${i}`) as string;
      const location = formData.get(`location_${i}`) as string;

      if (id && query) {
        await prisma.searchConfig.update({
          where: { id },
          data: { query, location }
        });
      }
    }

    // 2. Process new search entry
    const newQuery = formData.get("new_query") as string;
    const newLocation = formData.get("new_location") as string;

    if (newQuery) {
      await prisma.searchConfig.create({
        data: {
          userId: session.user.id,
          query: newQuery,
          location: newLocation,
          jobBoards: ['Greenhouse', 'Lever'] // Default boards
        }
      });
    }

    const url = new URL(req.url);
    url.pathname = "/dashboard/search";
    url.searchParams.set("success", "true");
    
    return NextResponse.redirect(url, { status: 303 });
  } catch (error) {
    console.error("Search config update error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

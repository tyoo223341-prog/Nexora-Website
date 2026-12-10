import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "Masukkan judul lagu atau nama artis." }, { status: 400 });
  if (q.length > 120) return NextResponse.json({ error: "Kata pencarian terlalu panjang." }, { status: 400 });

  try {
    const url = new URL("https://itunes.apple.com/search");
    url.search = new URLSearchParams({ term: q, entity: "song", limit: "20", country: "ID" }).toString();
    const response = await fetch(url, { next: { revalidate: 300 } });
    if (!response.ok) throw new Error("Layanan pencarian musik sedang tidak tersedia.");
    const data = await response.json();
    return NextResponse.json({ results: data.results ?? [] }, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Pencarian musik gagal." }, { status: 502 });
  }
}

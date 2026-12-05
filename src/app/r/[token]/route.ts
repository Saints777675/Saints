import { NextResponse } from "next/server";
import { ApiError } from "@/server/core/api";
import { parseGoogleReviewUrl } from "@/features/reviews/validation";
import { resolvePublicReviewClick } from "@/server/modules/reviews/service";

type Context = { params: Promise<{ token: string }> };

const commonHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(_request: Request, { params }: Context) {
  const { token } = await params;
  try {
    const destination = await resolvePublicReviewClick(token);
    const safeUrl = destination ? parseGoogleReviewUrl(destination) : null;
    if (!safeUrl) {
      return new NextResponse("Convite de avaliação indisponível ou expirado.", {
        status: 404,
        headers: { ...commonHeaders, "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return NextResponse.redirect(safeUrl, { status: 302, headers: commonHeaders });
  } catch (error) {
    if (error instanceof ApiError && error.code === "rate_limited") {
      return new NextResponse("Aguarde um minuto antes de tentar novamente.", {
        status: 429,
        headers: { ...commonHeaders, "Retry-After": "60", "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return new NextResponse("Não foi possível abrir o link de avaliação.", {
      status: 503,
      headers: { ...commonHeaders, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

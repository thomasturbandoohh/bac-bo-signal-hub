import { Logo } from "@/components/bacbo/Logo";
import cover from "@/assets/login-cover.webp";

/** Fades the photo out at its edges so it melts into the blurred background, with no black frame. */
const FEATHER =
  "linear-gradient(to bottom, transparent 0%, black 12%, black 62%, transparent 100%), linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)";

/** Login cover: a static photo with the wordmark on top, blending into the blurred page background. */
export function LoginHero() {
  return (
    <div className="relative isolate h-[70vh] min-h-[460px] w-full overflow-hidden sm:h-[34vh] sm:min-h-[240px] lg:h-[80vh] lg:w-1/2">
      {/* Photo */}
      <div
        className="absolute inset-x-0 -top-[24vw] h-[150vw] sm:-inset-6 sm:h-auto"
        style={{
          maskImage: FEATHER,
          WebkitMaskImage: FEATHER,
          maskComposite: "intersect",
          WebkitMaskComposite: "source-in",
        }}
      >
        <img
          src={cover}
          alt="Foto de fundo da página de login"
          width={960}
          height={1280}
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-top sm:object-[center_40%]"
        />
      </div>

      {/* Wordmark over the photo. */}
      <div className="absolute inset-x-0 top-6 z-10 flex justify-center sm:top-7 lg:top-10">
        <Logo size="lg" />
      </div>
    </div>
  );
}

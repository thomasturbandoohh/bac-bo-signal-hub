import { Logo } from "@/components/bacbo/Logo";
import cover from "@/assets/login-cover.webp";

/** Login cover: a static photo with the wordmark on top and a soft fade into the form. */
export function LoginHero() {
  return (
    <div className="relative isolate h-[70vh] min-h-[460px] w-full overflow-hidden sm:h-[34vh] sm:min-h-[240px] lg:h-[80vh] lg:w-1/2 lg:rounded-[2rem]">
      {/* Photo */}
      <div className="absolute inset-x-0 -top-[24vw] h-[150vw] sm:-inset-6 sm:h-auto">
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
        <div className="drop-shadow-[0_4px_18px_var(--background)]">
          <Logo size="lg" />
        </div>
      </div>

      {/* Soft vignette + fade into the form on phones. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,transparent_55%,var(--background)_100%)] opacity-70" />
      {/* Phones: the photo continues behind the form, blurred so it never competes with the fields. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] backdrop-blur-[2px] sm:hidden"
        style={{
          maskImage: "linear-gradient(to bottom, transparent, black 35%)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent, black 35%)",
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/30 via-transparent via-45% to-background lg:hidden" />
    </div>
  );
}

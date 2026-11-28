import { AppPreview } from "@/components/landing/app-preview";

/** Full Crackjob app demo — directly under the hero. */
export function AppDemoSection() {
  return (
    <section
      id="demo"
      className="relative mt-5 px-3 pb-16 pt-0 md:mt-8 md:px-6 md:pb-24"
      aria-label="Crackjob app demo"
    >
      <div className="mx-auto w-full max-w-[90rem]">
        <AppPreview />
      </div>
    </section>
  );
}

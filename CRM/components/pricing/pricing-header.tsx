import SectionHeading from "@/components/site/section-heading"

export default function PricingHeader() {
  return (
    <div>
      <SectionHeading eyebrow="Planned pricing" align="center">
        Simple plans that <span>grow</span> with <em>you</em>
      </SectionHeading>
      <p className="mx-auto mt-6 max-w-2xl text-center text-lg text-slate-600">
        SocialSync is in development and the pilot is free. These are the plans we expect to offer afterwards; prices and
        features may change.
      </p>
    </div>
  )
}

// The planned workflow. Keep this wording in the future tense until each step works.
const steps = [
  {
    title: "Connect accounts",
    text: "You'll link Instagram, a Facebook Page, TikTok and YouTube once, and hear from us when one needs reconnecting.",
  },
  {
    title: "Create content",
    text: "You'll write one caption and add a photo or video, then adjust and preview it for each platform.",
  },
  {
    title: "Schedule & publish",
    text: "You'll post now or pick a time, with no copy-pasting between apps.",
  },
  {
    title: "Track & grow",
    text: "You'll see what went live on each platform and retry anything that failed.",
  },
]

const rings = [
  { value: 4, max: 4, label: "Platforms planned", display: "4" },
  { value: 1, max: 1, label: "Caption to write", display: "1" },
]

function Ring({ value, max, label, display }: (typeof rings)[number]) {
  const r = 54
  const c = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-36 w-36">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" className="stroke-slate-200" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - value / max)}
            className="stroke-blue-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-slate-900">{display}</span>
        </div>
      </div>
      <span className="mt-3 text-center text-sm text-slate-500">{label}</span>
    </div>
  )
}

export default function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="mb-10 text-center text-3xl font-bold text-slate-900">How it will work</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <div
              key={step.title}
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-500 hover:shadow-xl hover:shadow-blue-500/10"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-lg font-bold text-white">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h4 className="mt-5 text-lg font-semibold text-slate-800">{step.title}</h4>
              <div className="my-4 h-0.5 w-12 bg-gradient-to-r from-blue-500 to-green-500" />
              <p className="text-sm leading-relaxed text-slate-500">{step.text}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-16 grid max-w-md grid-cols-2 gap-8">
          {rings.map((ring) => (
            <Ring key={ring.label} {...ring} />
          ))}
        </div>
      </div>
    </section>
  )
}

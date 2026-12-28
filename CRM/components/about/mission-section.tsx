import { CheckCircle } from "lucide-react"

const values = [
  {
    name: "Simplicity",
    description:
      "We believe that powerful tools should be easy to use. We design for solo creators and small teams first.",
  },
  {
    name: "Innovation",
    description:
      "We test new ideas with pilot users and keep the ones that save them time.",
  },
  {
    name: "Reliability",
    description:
      "Scheduled posts have to go out on time. We won't charge for publishing until it works dependably.",
  },
  {
    name: "Customer-First",
    description:
      "Pilot users help decide what we build next.",
  },
]

export default function MissionSection() {
  return (
    <div className="bg-slate-50 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto grid max-w-2xl grid-cols-1 gap-x-8 gap-y-16 sm:gap-y-20 lg:mx-0 lg:max-w-none lg:grid-cols-2">
          <div className="lg:pr-8 lg:pt-4">
            <div className="lg:max-w-lg">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-blue-500">Our mission</h2>
              <p className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Empowering digital creators</p>
              <p className="mt-6 text-lg leading-8 text-muted-foreground">
                We want creators and small businesses to keep up a consistent online presence without the complexity.
              </p>
              <dl className="mt-10 max-w-xl space-y-8 text-base leading-7 text-muted-foreground lg:max-w-none">
                {values.map((value) => (
                  <div key={value.name} className="relative pl-9">
                    <dt className="inline font-semibold">
                      <CheckCircle className="absolute left-1 top-1 h-5 w-5 text-blue-500" aria-hidden="true" />
                      {value.name}
                    </dt>{" "}
                    <dd className="inline">{value.description}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <div className="grid grid-cols-1 grid-rows-2 gap-4 sm:gap-6 lg:gap-8">
            <div className="rounded-xl bg-gradient-to-br from-blue-500/20 to-teal-500/20 p-6 flex items-center justify-center">
              <div className="text-center">
                <div className="text-5xl font-bold text-blue-500 mb-2">4</div>
                <div className="text-lg font-medium">Platforms planned</div>
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-green-500/20 to-teal-500/20 p-6 flex items-center justify-center">
              <div className="text-center">
                <div className="text-5xl font-bold text-green-500 mb-2">Free</div>
                <div className="text-lg font-medium">During the pilot</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

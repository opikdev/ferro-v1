import ferroIcon from "@/assets/ferro-icon.png";

/** A quarter of the ring is lit; the rest is the track it runs on. */
const ARC = 25;
const RING = 100;

/** Before the first connection: the logo, ringed by a spinner. A quick start shows nothing. */
export function StartingScreen() {
  return (
    <div className="flex flex-1 reveal-late items-center justify-center">
      <div className="relative flex size-20 items-center justify-center">
        <svg
          viewBox="0 0 80 80"
          aria-hidden
          className="absolute inset-0 animate-spin text-progress [animation-duration:1.1s] motion-reduce:[animation-duration:3s]"
        >
          <circle cx="40" cy="40" r="38" fill="none" strokeWidth="2" className="stroke-border" />
          <circle
            cx="40"
            cy="40"
            r="38"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            pathLength={RING}
            strokeDasharray={`${ARC} ${RING - ARC}`}
            className="stroke-current"
          />
        </svg>
        <img src={ferroIcon} alt="" className="size-12" />
      </div>
      <output className="sr-only">Starting Ferro</output>
    </div>
  );
}

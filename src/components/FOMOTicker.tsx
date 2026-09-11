const messages = [
  'Every missed call is a parent dialing the next school on Google',
  "Parents call after work, which is exactly when you're on the mat",
  "Voicemail records the lead. It doesn't keep it.",
  "You don't have a lead problem. You have a response problem.",
  "Your competitor closes at 8 PM. You don't.",
  'Keep your front desk. Let MatBoss catch the calls it misses.',
  'Every hour of silence lowers the chance a trial shows up',
  'One extra student a month pays for the system',
];

export default function FOMOTicker() {
  const doubled = [...messages, ...messages];

  return (
    <div className="bg-dojo-dark border-b border-dojo-red/20 py-1.5 fomo-ticker">
      <div className="fomo-ticker-content">
        {doubled.map((msg, i) => (
          <span
            key={i}
            className="mx-5 inline-flex items-center text-[11px] text-gray-400 font-mono sm:mx-8 sm:text-xs"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-dojo-red mr-2 animate-pulse" />
            {msg}
          </span>
        ))}
      </div>
    </div>
  );
}

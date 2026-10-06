const messages = [
  'Peak call time and peak class time are the same hour',
  "Your busiest call hour is your least available hour",
  "Nobody leaves a voicemail. She taps the next school on Google.",
  'Voicemail is a robot too. It is just a worse one, and it closes zero percent.',
  "You don't have a lead problem. You have a phone problem.",
  'Your competitor does not have to be better. He just has to pick up.',
  'You are paying to make the phone ring. Then letting it ring.',
  'Keep your front desk. Cover the hours nobody can hold.',
  "One recovered student pays for the year. Everything after that is yours.",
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

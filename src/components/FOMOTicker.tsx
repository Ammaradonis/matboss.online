const messages = [
  'Only 3 diagnosis slots left this week for Calaveras schools',
  '2 Calaveras BJJ academies booked this morning',
  'New: Enrollment leakage report available for Calaveras dojos',
  'East Bay martial arts schools recovered 47 no-shows last month',
  'A Park Street dojo just locked in their Enrollment Engine',
  '92% of Calaveras trial no-shows never rebook — unless automated',
  'A Bay Farm karate school added 6 students last month with MatBoss',
  'Limited availability — Calaveras Leakage Diagnosis filling fast',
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

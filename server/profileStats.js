// Consumption dates are local calendar keys. Count today (or yesterday until today's first log).
function dayStreak(dates, today) {
  const days = new Set(dates);
  const cursor = new Date(today + 'T00:00:00Z');
  const previous = () => cursor.setUTCDate(cursor.getUTCDate() - 1);
  if (!days.has(today)) previous();
  let count = 0;
  while (days.has(cursor.toISOString().slice(0, 10))) {
    count++;
    previous();
  }
  return count;
}

module.exports = { dayStreak };

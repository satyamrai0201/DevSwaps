export function getDateInputValue(date = new Date()) {
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function nextDateForWeekday(weekday, time = '') {
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const target = weekdays.indexOf(weekday);
  if (target < 0) return '';
  const date = new Date();
  let daysAhead = (target - date.getDay() + 7) % 7;
  if (daysAhead === 0 && time) {
    const [hours, minutes] = time.split(':').map(Number);
    if (hours < date.getHours() || (hours === date.getHours() && minutes <= date.getMinutes())) daysAhead = 7;
  }
  date.setDate(date.getDate() + daysAhead);
  return getDateInputValue(date);
}

export const toMinutes = (milliseconds?: number) => {
  if (!milliseconds) {
    return "0 min";
  }

  const totalMinutes = Math.round(milliseconds / 60000);
  return `${totalMinutes} min`;
};

// The old report contains the share *before* applying the rank multiplier
// and experience cap. Use the authoritative roster delta for new and old saves.
export function companyExperience(report, army) {
  const before = report.unitExperienceBefore;
  return army.reduce((total, member) => {
    const initial = before?.[member.instanceId];
    return Number.isFinite(initial) ? total + Math.max(0, member.exp - initial) : total;
  }, 0);
}

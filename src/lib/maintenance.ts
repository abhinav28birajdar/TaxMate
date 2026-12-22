export function parseMaintenanceSetting(value: unknown) {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }

  const config = value && typeof value === 'object'
    ? value as Record<string, unknown>
    : {};
  return {
    enabled: value === true || config.enabled === true,
    title: typeof config.title === 'string' ? config.title : '',
    message: typeof config.message === 'string' ? config.message : '',
    estimatedResumeAt: typeof config.estimatedResumeAt === 'string' ? config.estimatedResumeAt : '',
  };
}

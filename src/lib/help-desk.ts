import type { HelpDeskConfig, SystemSetting } from '@/types';

export const HELP_DESK_SETTING_KEY = 'help_desk_config';

export const DEFAULT_HELP_DESK_CONFIG: HelpDeskConfig = {
  title: 'IT Support Help Desk',
  subtitle: 'For urgent network or server emergencies, contact central IT:',
  contacts: [
    {
      id: 'hd-ebere',
      name: 'Engr. Ebere Emelike',
      position: 'IT Team Lead',
      hotline: '+234 803 409 3347',
      email: 'ebere.emelike@joehanmarketing.org',
    },
    {
      id: 'hd-adedamola',
      name: 'Adedamola Ogunlala',
      position: 'Application Support Engineer',
      hotline: '+234 916 796 5298 / +234 901 691 6974',
      email: 'adedamola.ogunlala@joehanmarketing.org',
    },
  ],
};

/**
 * Extracts and validates the public Help Desk configuration from system_settings,
 * falling back cleanly to the default central IT contacts when unset.
 */
export function parseHelpDeskConfigFromSettings(
  settings: SystemSetting[] | undefined | null
): HelpDeskConfig {
  const entry = settings?.find((s) => s.key === HELP_DESK_SETTING_KEY);
  if (!entry) return DEFAULT_HELP_DESK_CONFIG;

  let raw: unknown = entry.value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return DEFAULT_HELP_DESK_CONFIG;
    }
  }

  if (!raw || typeof raw !== 'object') return DEFAULT_HELP_DESK_CONFIG;
  const obj = raw as Partial<HelpDeskConfig>;
  const contacts = Array.isArray(obj.contacts)
    ? obj.contacts
        .filter(
          (c): c is HelpDeskConfig['contacts'][number] =>
            Boolean(c) &&
            typeof c === 'object' &&
            typeof c.name === 'string' &&
            c.name.trim().length > 0
        )
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `hd-${idx + 1}`,
          name: c.name.trim(),
          position: typeof c.position === 'string' ? c.position.trim() : '',
          hotline: typeof c.hotline === 'string' ? c.hotline.trim() : '',
          email: typeof c.email === 'string' ? c.email.trim() : '',
        }))
    : [];

  if (contacts.length === 0) return DEFAULT_HELP_DESK_CONFIG;

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : DEFAULT_HELP_DESK_CONFIG.title,
    subtitle:
      typeof obj.subtitle === 'string' && obj.subtitle.trim()
        ? obj.subtitle.trim()
        : DEFAULT_HELP_DESK_CONFIG.subtitle,
    contacts,
  };
}

/** Splits a hotline string like "+234 916 ... / +234 901 ..." into clickable tel: entries. */
export function splitHotlineNumbers(
  hotline: string
): { display: string; telHref: string }[] {
  return hotline
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((display) => ({
      display,
      telHref: `tel:${display.replace(/[^\d+]/g, '')}`,
    }));
}

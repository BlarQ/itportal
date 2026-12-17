/*!
 * @license Proprietary — All Rights Reserved
 * Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>.
 * Voluntarily designed and developed by Adedamola Ogunlala (collinsogunlala@gmail.com)
 * for the internal operational use of JoeHan Network Marketing LTD. Voluntary provision
 * grants limited internal operational use only and does NOT transfer or assign
 * intellectual property ownership. See /LICENSE and /legal for full terms.
 */

export const IP_AUTHOR_NAME = 'Adedamola Ogunlala' as const;
export const IP_AUTHOR_EMAIL = 'collinsogunlala@gmail.com' as const;
export const IP_AUTHOR_MAILTO = `mailto:${IP_AUTHOR_EMAIL}` as const;
export const IP_AUTHOR_WITH_EMAIL = `${IP_AUTHOR_NAME} (${IP_AUTHOR_EMAIL})` as const;
export const IP_BENEFICIARY_SHORT = 'JoeHan' as const;
export const IP_BENEFICIARY_LEGAL = 'JoeHan Network Marketing LTD' as const;
export const IP_PRODUCT_NAME = 'JoeHan IT Service Desk' as const;
export const IP_COPYRIGHT_START_YEAR = 2026 as const;
export const IP_LEGAL_PATH = '/legal' as const;

export function getCopyrightYearRange(currentYear: number = new Date().getFullYear()): string {
  return currentYear > IP_COPYRIGHT_START_YEAR
    ? `${IP_COPYRIGHT_START_YEAR}–${currentYear}`
    : `${IP_COPYRIGHT_START_YEAR}`;
}

export function getCopyrightLine(currentYear?: number): string {
  return `© ${getCopyrightYearRange(currentYear)} ${IP_AUTHOR_NAME}. All rights reserved.`;
}

export function getVoluntaryCreditLine(): string {
  return `Voluntarily designed for ${IP_BENEFICIARY_SHORT} by ${IP_AUTHOR_WITH_EMAIL}`;
}

export function getFullAttributionSentence(currentYear?: number): string {
  return `${getVoluntaryCreditLine()} · ${getCopyrightLine(currentYear)}`;
}

export const IP_SUMMARY_DECLARATION =
  `This product was independently and voluntarily designed and developed by ${IP_AUTHOR_WITH_EMAIL} for the internal operational use of ${IP_BENEFICIARY_LEGAL}. All intellectual property rights in the software, source code, architecture, and design remain exclusively with ${IP_AUTHOR_NAME}.` as const;

export const IP_TRADEMARK_SEPARATION =
  `"${IP_BENEFICIARY_SHORT}", "${IP_BENEFICIARY_LEGAL}", its corporate logo, and all operational records submitted through this platform remain the property of ${IP_BENEFICIARY_LEGAL}.` as const;

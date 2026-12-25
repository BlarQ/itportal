/*!
 * @license Proprietary — All Rights Reserved
 * Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>.
 * Designed and built by Adedamola Ogunlala (collinsogunlala@gmail.com) to support
 * the IT team at JoeHan Network Marketing LTD. This product is NOT transferable
 * to JoeHan, but may be used by JoeHan strictly for internal team operations.
 * See /LICENSE and /legal for full terms.
 */

export const IP_AUTHOR_NAME = 'Adedamola Ogunlala' as const;
export const IP_AUTHOR_EMAIL = 'collinsogunlala@gmail.com' as const;
export const IP_AUTHOR_MAILTO = `mailto:${IP_AUTHOR_EMAIL}` as const;
export const IP_AUTHOR_LINKEDIN = 'https://www.linkedin.com/in/adedamolaogunlala' as const;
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

export function getAuthorCreditLine(): string {
  return `Built to support the ${IP_BENEFICIARY_SHORT} team by ${IP_AUTHOR_WITH_EMAIL}`;
}

export function getFullAttributionSentence(currentYear?: number): string {
  return `${getAuthorCreditLine()} · ${getCopyrightLine(currentYear)}`;
}

export const IP_SUMMARY_DECLARATION =
  `This product was independently designed and built by ${IP_AUTHOR_WITH_EMAIL} to support the IT team at ${IP_BENEFICIARY_LEGAL}. This product is not transferable to ${IP_BENEFICIARY_SHORT}, but may be used by ${IP_BENEFICIARY_SHORT} strictly for its internal operational needs. All intellectual property rights in the software, source code, architecture, and design remain exclusively with ${IP_AUTHOR_NAME}.` as const;

export const IP_TRADEMARK_SEPARATION =
  `"${IP_BENEFICIARY_SHORT}", "${IP_BENEFICIARY_LEGAL}", its corporate logo, and all operational records submitted through this platform remain the property of ${IP_BENEFICIARY_LEGAL}.` as const;

import { companyLogoBucket } from '@nimzo/shared';
import { privateFileCache } from '@/lib/private-file-cache';

const logos = privateFileCache(companyLogoBucket, 'company-logo');

export const cacheCompanyLogo = logos.save;
export const cachedCompanyLogo = logos.find;
export const clearCompanyLogo = logos.clear;

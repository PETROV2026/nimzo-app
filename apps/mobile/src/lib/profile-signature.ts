import { signatureBucket } from '@nimzo/shared';
import { privateFileCache } from '@/lib/private-file-cache';

const signatures = privateFileCache(signatureBucket, 'profile-signature');

export const cacheProfileSignature = signatures.save;
export const cachedProfileSignature = signatures.find;
export const clearProfileSignature = signatures.clear;

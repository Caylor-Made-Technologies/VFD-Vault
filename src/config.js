// Paid unlock settings. The one outside address the app may talk to is the license server below
// (a test checks that nothing else in the app reaches outside, and that the page's CSP allows only it).
export const LICENSE = {
  // The license server (VFD Vault's own, in Caylor Made Technologies' Supabase account).
  api: 'https://jtpkrjwyuxuiebocknpt.supabase.co/functions/v1/license',
  // The checkout page link from the store. Empty: buying isn't open yet, so nobody is ever asked to pay
  // with no way to do it, and the free limit isn't enforced (keys made by hand still unlock).
  checkout: '',
  price: '$19',
  freeDrives: 3,
  maxPhones: 3,
  // The license server's public key, so an unlocked phone can prove it with no signal. Empty until the
  // server has made its key; until then an unlock is confirmed online each time the app opens.
  publicKey: null,
};

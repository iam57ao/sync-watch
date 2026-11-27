import { getSetting, setSetting } from '../db/index.js';

export interface SystemSettings {
  allowRegistration: boolean;
  defaultLocalMediaAccess: boolean;
  requireCaptcha: boolean;
}

export const settingsRepo = {
  getSystemSettings(): SystemSettings {
    return {
      allowRegistration: getSetting('allow_registration', 'true') === 'true',
      defaultLocalMediaAccess: getSetting('default_local_media_access', 'false') === 'true',
      requireCaptcha: getSetting('require_captcha', 'true') === 'true',
    };
  },

  updateSystemSettings(patch: Partial<SystemSettings>): SystemSettings {
    if (typeof patch.allowRegistration === 'boolean') {
      setSetting('allow_registration', patch.allowRegistration ? 'true' : 'false');
    }
    if (typeof patch.defaultLocalMediaAccess === 'boolean') {
      setSetting('default_local_media_access', patch.defaultLocalMediaAccess ? 'true' : 'false');
    }
    if (typeof patch.requireCaptcha === 'boolean') {
      setSetting('require_captcha', patch.requireCaptcha ? 'true' : 'false');
    }
    return this.getSystemSettings();
  },
};

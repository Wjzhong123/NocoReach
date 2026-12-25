import { createClientLibraryConfig } from '@nocobase/dev-config/oxlint';

export default createClientLibraryConfig({
  overrides: [
    {
      files: ['client/pages/**/*.tsx'],
      rules: {
        'react/set-state-in-effect': 'off',
      },
    },
  ],
});

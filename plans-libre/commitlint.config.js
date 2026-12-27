# commitlint.config.js
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',     // Nouvelle fonctionnalité
        'fix',      // Correction de bug
        'docs',     // Documentation
        'style',    // Formatage, missing semi colons, etc
        'refactor', // Refactoring de code
        'perf',     // Amélioration de performance
        'test',     // Ajouter des tests
        'build',    // Changes qui affectent le système de build
        'ci',       // Changes à la configuration CI
        'chore',    // Autres changements qui ne modifient pas src ou tests
        'revert',   // Revert d'un commit
      ],
    ],
    'subject-case': [0],
    'header-max-length': [2, 'always', 100],
  },
};

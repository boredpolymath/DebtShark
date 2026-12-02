(() => {
  const legacyKeys = [
    'analyses', 'saved-library', 'servicing-events', 'timeline-followup',
    'resolve-case', 'resolve-evidence', 'resolve-contacts', 'resolve-deadlines',
  ];
  const migrationKey = 'debtshark:storage-migrated-v1';
  try {
    if (localStorage.getItem(migrationKey) === 'done') return;
    for (const name of legacyKeys) {
      const oldKey = 'bps-' + name;
      const value = localStorage.getItem(oldKey);
      if (value === null) continue;
      const newKey = 'debtshark:' + name;
      if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, value);
      // Remove this app's old copy only once the new copy is safely stored.
      localStorage.removeItem(oldKey);
    }
    localStorage.setItem(migrationKey, 'done');
  } catch (error) {
    // Retain any records we could not move and retry on the next load.
    console.warn('DebtShark could not finish moving its saved records.', error);
  }
})();

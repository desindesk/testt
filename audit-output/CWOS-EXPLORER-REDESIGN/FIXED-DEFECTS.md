# Problems found and fixed

| Problem | Since | Found by | Guarded by |
|---|---|---|---|
| The desktop app showed only the first 200 files of a Project | Before this work | Reading the code for large folders | `explorer.test.tsx`, desktop journey with 700 files |
| Reading 9,000 files took 13 seconds, because each was compared with all others. Now 7 seconds | Before | Desktop journey | `file-connection-engine.test.ts` |
| Folding a folder in one Project folded everything in the others | Before | Code review | `explorer.spec.ts` |
| Work Space was empty without a connection although it had been open before | Before | Test | `explorer.spec.ts` |
| A link to a folder lost the folder | This work | Pictures | `explorer.spec.ts` |
| Columns were not in line when a name was long | Before | Pictures | `explorer.spec.ts` |
| File names had no space twelve folders deep | This work | Speed measurement | `explorer.test.tsx` |
| Tiles used too few columns after a change of view | This work | Desktop pictures | `explorer.spec.ts` |
| The heading of the list on a phone named the wrong column | This work | Pictures | Pictures |
| The mobile app did not build after the change of the sidebar | This work | Build | Build |

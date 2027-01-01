## What changes

<!-- In plain language: what is different for people who use Lampion? -->

## Look at this carefully

<!-- The few places where a mistake would matter most. -->

## Security

<!-- Read docs/threat-model.md first. "None, because ..." is a good answer. -->

- **Which border does this touch?**
- **What could someone try with it?**
- **Which test proves that it is stopped?**

## Checks

- [ ] `npm test` passes
- [ ] A change in the security rules has a test that fails without it
- [ ] `docs/threat-model.md` is still true, also for everything new that is stored
- [ ] No new dependency or component, or the reason is in `docs/dependencies.md`
- [ ] Changes for the admin work with a keyboard and on a phone

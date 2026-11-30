-- Plan 03, step 5: each clip is heard in the language it was said in.
-- Additive: code that does not read the new columns keeps working.

-- The languages a shop orders in. Hindi (hi-IN) covers Hinglish: speech-to-text
-- reports Hinglish as Hindi. A clip is heard in one of these or not at all.
-- shops.language_code stays as the starting language: a clip whose language is
-- in doubt is heard again in the last language that passed, or in this one
-- before any has.
alter table shops
  add column languages text[] not null default '{hi-IN,gu-IN,en-IN}';

alter table shops
  add constraint shops_languages_known
    check (cardinality(languages) > 0 and languages <@ array['hi-IN', 'gu-IN', 'en-IN']),
  add constraint shops_language_code_spoken
    check (language_code = any (languages));

-- What speech-to-text guessed when it heard the clip with no language given.
-- language_probability is its confidence in that guess. language_code is the
-- language the kept transcript is in: the guess, or the language the clip was
-- heard again in when the guess was in doubt.
alter table utterances
  add column heard_as text;

-- 0035: A new kind of account for people outside MRI: partners (organisations and individuals who request
-- seed or seedlings and follow what happens to them). This file only adds the role. Run it on its own, and run 0036
-- afterwards: Postgres cannot use a new role value in the same step that creates it.
alter type user_role add value if not exists 'partner';

-- The database of the museum. An integer has 4 bytes here, like everything that is any good
create table if not exists exhibits (name text primary key, made integer not null, opened integer not null);
create table if not exists gate     (id serial primary key, car text not null, what text not null, at integer not null);
create table if not exists payments (id serial primary key, car text not null, euro integer not null, at integer not null);
create table if not exists tickets  (id serial primary key, kind text not null, at integer not null);

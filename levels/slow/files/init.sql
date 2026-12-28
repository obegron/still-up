create extension pg_stat_statements;
create table parcels (number text primary key, customer text not null, town text not null, state text not null);
insert into parcels select 'NP-' || lpad(i::text, 6, '0'), 'Customer ' || i * 7 % 9001, (array['Oslo', 'Bergen', 'Bodø', 'Tromsø', 'Hamar'])[i % 5 + 1], 'delivered' from generate_series(1, 200000) i;
-- What the twelve vans carry today, in the order in which they stop
create table stops (van int, place int, number text not null references parcels, primary key (van, place));
insert into stops select van, place, 'NP-' || lpad((200000 - van * 300 - place * 37 % 120)::text, 6, '0') from generate_series(1, 12) van, generate_series(1, 120) place;
update parcels set state = 'in van ' || van from stops where stops.number = parcels.number;
analyze;

create table articles (id serial primary key, name text, price int);
insert into articles (name, price) select 'lamp ' || i, i % 90 + 10 from generate_series(1, 2000) i;

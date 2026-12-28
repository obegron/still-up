-- Runs once, when the database is new. Each program has its own user, and four connections
create role orders login password 'shop' connection limit 4;
create role stock login password 'shop' connection limit 4;
grant create on schema public to orders, stock;

create table orders (id serial primary key, customer text not null, article text not null, amount int not null, state text not null);
create table stock (article text primary key, amount int not null);
-- What has come from the factory, ever. What is not sold must be in the warehouse
create table delivered (article text primary key, amount int not null);
insert into delivered values ('bench', 4000), ('chair', 9000), ('table', 3000);
insert into orders (customer, article, amount, state)
  select 'old-' || n, (array['bench', 'chair', 'table'])[1 + n % 3], 1 + n % 4, 'paid' from generate_series(1, 700) n;
insert into stock select article, d.amount - (select sum(o.amount) from orders o where o.article = d.article) from delivered d;
alter table orders owner to orders;
alter table stock owner to stock;

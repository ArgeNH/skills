create table users (id bigserial primary key, email text not null, password_hash text not null, is_staff boolean not null default false);
create table sessions (id uuid primary key, user_id bigint not null references users, expires_at timestamptz not null);
create table products (id bigserial primary key, name text not null, price_cents int not null check (price_cents > 0), stock int not null);
create table coupons (code text primary key, percent_off int not null check (percent_off between 1 and 90), expires_at timestamptz not null, used_at timestamptz);
comment on table coupons is 'Each coupon is good for one order.';
create table carts (user_id bigint primary key references users, address text, coupon_code text references coupons);
create table cart_items (user_id bigint references users, product_id bigint references products, quantity int not null, primary key (user_id, product_id));
create table orders (id bigserial primary key, user_id bigint not null references users, address text, total_cents int not null, charge_id text not null, refunded_at timestamptz, created_at timestamptz not null default now());
create table order_items (order_id bigint references orders, product_id bigint references products, quantity int not null);

create function take_stock(p_product bigint, p_quantity int) returns void language plpgsql as $$
declare v_stock int;
begin
  select stock into v_stock from products where id = p_product;
  if v_stock < p_quantity then raise exception 'out_of_stock'; end if;
  update products set stock = v_stock - p_quantity where id = p_product;
end $$;

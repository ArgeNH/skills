create or replace function take_stock(p_product bigint, p_quantity int) returns void language plpgsql as $$
begin
  update products set stock = stock - p_quantity where id = p_product and stock >= p_quantity;
  if not found then raise exception 'out_of_stock'; end if;
end $$;

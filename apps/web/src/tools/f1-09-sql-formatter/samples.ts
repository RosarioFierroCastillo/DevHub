export const F109_SAMPLE_SQL = `-- Consulta de órdenes recientes con literales y comentarios intactos
select o.order_id, o.customer_code, 'Cliente O''Reilly -- literal intacto' as nota, coalesce(o.total_amount, 0.00) as monto_total
from ventas.ordenes as o inner join ventas.clientes as c on c.customer_code = o.customer_code and c.activo = true
where o.created_at >= '2026-12-01' and (o.status = 'PAID' or o.status = 'SHIPPED')
order by o.created_at desc, o.order_id asc;`;

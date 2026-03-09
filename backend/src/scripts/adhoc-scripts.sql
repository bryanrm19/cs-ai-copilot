SELECT id, full_name, email, phone, account_number, status, created_at, notes
	FROM public.customers;

UPDATE public.customers
SET email = 'david.smith@email.com'
WHERE full_name = 'Dave Smith';

SELECT * from public.customers 
WHERE full_name = 'Dave Smith';


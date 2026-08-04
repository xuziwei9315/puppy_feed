-- Fix infinite recursion in dogs SELECT policy.
-- The old policy queried `dogs` inside a policy ON `dogs`, causing recursion.

DROP POLICY IF EXISTS dogs_select_member_or_public_list ON public.dogs;

CREATE POLICY dogs_select_authenticated
ON public.dogs
FOR SELECT
TO authenticated
USING (true);

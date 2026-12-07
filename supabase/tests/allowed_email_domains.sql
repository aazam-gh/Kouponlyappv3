begin;
do $$
declare student uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); admin uuid:=gen_random_uuid();
begin
 assert public.kouponly_school_email(' Student@RAJAGIRI.EDU.IN ');
 assert not public.kouponly_school_email('student@rajagiri.edu.in.attacker.com');
 assert not public.kouponly_school_email('student@sub.rajagiri.edu.in');
 assert not public.kouponly_school_email('student@@rajagiri.edu.in');
 assert not public.kouponly_school_email('@rajagiri.edu.in');
 assert not public.kouponly_school_email('student x@rajagiri.edu.in');
 assert not public.kouponly_school_email('pauljasonthykatt@gmail.com'),'Legacy exceptions must not survive';
 assert not public.kouponly_school_email('info@kouponly.in'),'Admin email is not a public student exception';
 insert into auth.users(id,email,email_confirmed_at) values(student,student||'@rajagiri.edu.in',now()),(outsider,outsider||'@gmail.com',now()),(admin,admin||'@example.net',now());
 perform set_config('test.student_uid',student::text,true);
 perform set_config('test.admin_uid',admin::text,true);

-- The replica copies every change from database A as it happens.
CREATE SUBSCRIPTION tickets_in
  CONNECTION 'host=db-a user=app password=app dbname=tour'
  PUBLICATION tickets_out;

/*
  Excavadora IoT estilizada y paramétrica
  Unidades: milímetros. Modelo visual; no representa un mecanismo listo para fabricar.

  Abre este archivo en OpenSCAD. Cambia los parámetros siguientes y pulsa F5
  para previsualizar o F6 para renderizar.
*/

// Pose del brazo (grados). El cucharón se orienta respecto al brazo secundario.
boom_angle = 28;
stick_angle = -72;
bucket_angle = 22;
cab_rotation = 0;

// Detalles opcionales.
show_treads = true;
show_hydraulics = true;
show_windows = true;

// Paleta.
yellow = [0.96, 0.66, 0.06];
yellow_light = [1.00, 0.79, 0.12];
rubber = [0.12, 0.13, 0.16];
track_grey = [0.30, 0.32, 0.36];
glass = [0.20, 0.69, 0.91, 0.78];
metal = [0.55, 0.58, 0.63];
dark = [0.09, 0.11, 0.14];

$fn = 28;

module rounded_block(size, radius=2) {
    // Bloque con esquinas suavizadas, centrado en el origen local.
    minkowski() {
        cube([max(0.1, size[0]-2*radius), max(0.1, size[1]-2*radius), max(0.1, size[2]-2*radius)], center=true);
        sphere(r=radius);
    }
}

module pin(point, radius=3, depth=18) {
    translate(point) rotate([90,0,0]) cylinder(h=depth, r=radius, center=true);
}

module beam_between(a, b, radius=5) {
    hull() {
        translate(a) sphere(r=radius);
        translate(b) sphere(r=radius);
    }
}

module hydraulic_rod(a, b, outer_r=3.2, inner_r=1.7) {
    color(metal) beam_between(a,b,outer_r);
    // Brillante barra interior visible junto a uno de los extremos.
    mid = [a[0]*0.43+b[0]*0.57, a[1]*0.43+b[1]*0.57, a[2]*0.43+b[2]*0.57];
    color([0.84,0.86,0.89]) beam_between(mid,b,inner_r);
}

module track_assembly(side=1) {
    track_y = side*27;
    wheel_z = 13;
    wheel_x = 34;
    color(rubber)
        hull() {
            translate([-wheel_x,track_y,wheel_z]) rotate([90,0,0]) cylinder(h=9,r=12,center=true);
            translate([ wheel_x,track_y,wheel_z]) rotate([90,0,0]) cylinder(h=9,r=12,center=true);
        }

    // Ruedas y rodillos interiores.
    for (x=[-wheel_x,wheel_x]) {
        color(track_grey) translate([x,track_y,wheel_z]) rotate([90,0,0]) cylinder(h=10,r=8.2,center=true);
        color(dark) translate([x,track_y-side*5.3,wheel_z]) rotate([90,0,0]) cylinder(h=1.4,r=3.1,center=true);
    }
    for (x=[-18,0,18])
        color(track_grey) translate([x,track_y,wheel_z]) rotate([90,0,0]) cylinder(h=8,r=4.2,center=true);

    if (show_treads) {
        // Tacos sobre las secciones rectas superior e inferior de cada oruga.
        for (x=[-31:7:31], z=[2,24])
            color(track_grey) translate([x,track_y,z]) cube([3.5,10,2.2],center=true);
        // Relieves laterales que hacen visible la banda en una vista oblicua.
        for (x=[-29:9:29]) {
            color(track_grey) translate([x,track_y-side*5.2,2.8]) cube([2.5,1.2,2.2],center=true);
            color(track_grey) translate([x,track_y-side*5.2,23.2]) cube([2.5,1.2,2.2],center=true);
        }
    }
}

module lower_chassis() {
    color([0.22,0.24,0.28]) translate([0,0,27]) rounded_block([72,39,17],3);
    color(yellow) translate([-3,0,36]) rounded_block([54,36,12],3);
    color(yellow_light) translate([-9,0,43]) rounded_block([28,34,7],2);
    // Contrapeso posterior.
    color(yellow) translate([-30,0,42]) rounded_block([16,36,18],3);
    color(dark) translate([-38,0,42]) rounded_block([2,29,12],1);
}

module cabin() {
    rotate([0,0,cab_rotation]) {
        // Plataforma giratoria.
        color(dark) translate([-3,0,47]) cylinder(h=5,r=21,center=true);
        color(yellow) translate([-3,0,51]) cylinder(h=5,r=18,center=true);

        // Cabina con techo y bastidor amarillo.
        color(yellow) {
            translate([-9,0,70]) rounded_block([29,31,31],2.5);
            translate([-9,0,87]) rounded_block([32,34,4],1.5);
            translate([-9,0,53]) rounded_block([31,34,5],1.5);
        }
        if (show_windows) {
            // Cristales laterales en la cara visible y en la opuesta.
            for (side=[-1,1]) {
                color(glass)
                    translate([-9,side*15.8,70])
                    rotate([90,0,0])
                    linear_extrude(height=0.8,center=true)
                    polygon(points=[[-11,-12],[7,-12],[7,10],[-7,13],[-11,8]]);
                color(dark)
                    translate([-9,side*16.3,68])
                    rotate([90,0,0])
                    linear_extrude(height=0.5,center=true)
                    polygon(points=[[-1,-11],[0,-11],[0,12],[-1,12]]);
            }
            // Parabrisas delantero.
            color(glass) translate([6.0,0,71]) rotate([0,-12,0]) cube([1,22,22],center=true);
        }
        // Escape, faro y manija.
        color(dark) translate([-25,-8,60]) cylinder(h=13,r=2.4);
        color([1,0.91,0.5]) translate([7,-12,55]) sphere(r=2.4);
        color(dark) translate([-4,-17,62]) cube([1.3,1.2,14],center=true);
    }
}

module excavator_arm() {
    pivot = [20,0,51];
    elbow = [pivot[0]+43*cos(boom_angle),0,pivot[2]+43*sin(boom_angle)];
    tip = [elbow[0]+34*cos(boom_angle+stick_angle),0,elbow[2]+34*sin(boom_angle+stick_angle)];
    bucket_orientation = boom_angle+stick_angle+bucket_angle;

    // Brazo principal y articulación.
    color(yellow) beam_between(pivot,elbow,7.2);
    color(yellow_light) beam_between([pivot[0],-5,pivot[2]+3],[elbow[0],-5,elbow[2]+3],2.1);
    color(dark) pin(pivot,5,24);
    color(dark) pin(elbow,4.6,22);

    // Brazo secundario y terminal.
    color(yellow) beam_between(elbow,tip,5.8);
    color(yellow_light) beam_between([elbow[0],-4,elbow[2]-2],[tip[0],-4,tip[2]-2],1.7);
    color(dark) pin(tip,3.7,18);

    if (show_hydraulics) {
        hydraulic_rod([pivot[0]+3,-8,pivot[2]+4],[elbow[0]-7,-8,elbow[2]-1],3.4,1.7);
        hydraulic_rod([elbow[0]+2,-7,elbow[2]-1],[tip[0]-5,-7,tip[2]+3],2.7,1.4);
    }

    // Cucharón simplificado, construido como una pieza extruida.
    translate(tip) rotate([0,-bucket_orientation,0]) rotate([90,0,0]) {
        color(track_grey)
            linear_extrude(height=19,center=true)
            polygon(points=[[-8,4],[10,3],[20,-9],[13,-19],[-4,-15],[-12,-5]]);
        color(dark) {
            for (x=[8,14,20])
                translate([x,-12,0]) rotate([0,0,-18]) cube([7,3,20],center=true);
        }
        color(yellow) beam_between([-8,4,0],[10,3,0],2.4);
    }
}

module excavator() {
    // Chasis y orugas.
    track_assembly(-1);
    track_assembly(1);
    lower_chassis();
    cabin();
    excavator_arm();
}

// Coloca la base sobre Z=0. El eje X apunta hacia el cucharón.
excavator();

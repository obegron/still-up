# Counts the stars in one picture. Belongs to night.sh
/^first/  { x = $2 }
/^dark/   { dark = $2 }
/^pixels/ { pixels = $2 }
END {
  do {
    x = (x * 1103 + 12345) % 1000003
    if (x >= dark) place[++stars] = sprintf("%-12000d", x)   # a star, and what is around it
    i++
  } while (i != pixels)
  print stars
}

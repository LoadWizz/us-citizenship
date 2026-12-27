/* =========================================================================
 * states-data.js — 50 eyalet: başkent, vali, iki senatör
 * Kaynak (27 Aralık 2026'da indirildi, betikle üretildi):
 *   vali    nga.org/governors      senatör senate.gov senators_cfm.xml
 * Ocak 2027'de birçok koltuk değişir; uygulama kullanıcıya kontrol ettirir.
 * [kısaltma, eyalet, başkent, vali, senatör, senatör]
 * ========================================================================= */
"use strict";

const STATES_CHECKED = "2026-12-27";
const STATES = [
  ["AL", "Alabama", "Montgomery", "Kay Ivey", "Katie Boyd Britt", "Tommy Tuberville"],
  ["AK", "Alaska", "Juneau", "Jonathan Kreiss-Tomkins", "Lisa Murkowski", "Dan Sullivan"],
  ["AZ", "Arizona", "Phoenix", "Katie Hobbs", "Ruben Gallego", "Mark Kelly"],
  ["AR", "Arkansas", "Little Rock", "Sarah Huckabee Sanders", "John Boozman", "Tom Cotton"],
  ["CA", "California", "Sacramento", "Gavin Newsom", "Alex Padilla", "Adam B. Schiff"],
  ["CO", "Colorado", "Denver", "Jared Polis", "Michael F. Bennet", "John W. Hickenlooper"],
  ["CT", "Connecticut", "Hartford", "Ned Lamont", "Richard Blumenthal", "Christopher Murphy"],
  ["DE", "Delaware", "Dover", "Matt Meyer", "Lisa Blunt Rochester", "Christopher A. Coons"],
  ["FL", "Florida", "Tallahassee", "Ron DeSantis", "Ashley Moody", "Rick Scott"],
  ["GA", "Georgia", "Atlanta", "Brian Kemp", "Jon Ossoff", "Raphael G. Warnock"],
  ["HI", "Hawaii", "Honolulu", "Josh Green", "Mazie K. Hirono", "Brian Schatz"],
  ["ID", "Idaho", "Boise", "Brad Little", "Mike Crapo", "James E. Risch"],
  ["IL", "Illinois", "Springfield", "JB Pritzker", "Tammy Duckworth", "Richard J. Durbin"],
  ["IN", "Indiana", "Indianapolis", "Mike Braun", "Jim Banks", "Todd Young"],
  ["IA", "Iowa", "Des Moines", "Kim Reynolds", "Joni Ernst", "Chuck Grassley"],
  ["KS", "Kansas", "Topeka", "Laura Kelly", "Roger Marshall", "Jerry Moran"],
  ["KY", "Kentucky", "Frankfort", "Andy Beshear", "Mitch McConnell", "Rand Paul"],
  ["LA", "Louisiana", "Baton Rouge", "Jeff Landry", "Bill Cassidy", "John Kennedy"],
  ["ME", "Maine", "Augusta", "Janet Mills", "Susan M. Collins", "Angus S., Jr. King"],
  ["MD", "Maryland", "Annapolis", "Wes Moore", "Angela D. Alsobrooks", "Chris Van Hollen"],
  ["MA", "Massachusetts", "Boston", "Maura Healey", "Edward J. Markey", "Elizabeth Warren"],
  ["MI", "Michigan", "Lansing", "Gretchen Whitmer", "Gary C. Peters", "Elissa Slotkin"],
  ["MN", "Minnesota", "Saint Paul", "Tim Walz", "Amy Klobuchar", "Tina Smith"],
  ["MS", "Mississippi", "Jackson", "Tate Reeves", "Cindy Hyde-Smith", "Roger F. Wicker"],
  ["MO", "Missouri", "Jefferson City", "Mike Kehoe", "Josh Hawley", "Eric Schmitt"],
  ["MT", "Montana", "Helena", "Greg Gianforte", "Steve Daines", "Tim Sheehy"],
  ["NE", "Nebraska", "Lincoln", "Jim Pillen", "Deb Fischer", "Pete Ricketts"],
  ["NV", "Nevada", "Carson City", "Joe Lombardo", "Catherine Cortez Masto", "Jacky Rosen"],
  ["NH", "New Hampshire", "Concord", "Kelly Ayotte", "Margaret Wood Hassan", "Jeanne Shaheen"],
  ["NJ", "New Jersey", "Trenton", "Mikie Sherrill", "Cory A. Booker", "Andy Kim"],
  ["NM", "New Mexico", "Santa Fe", "Michelle Lujan Grisham", "Martin Heinrich", "Ben Ray Luján"],
  ["NY", "New York", "Albany", "Kathy Hochul", "Kirsten E. Gillibrand", "Charles E. Schumer"],
  ["NC", "North Carolina", "Raleigh", "Josh Stein", "Ted Budd", "Thom Tillis"],
  ["ND", "North Dakota", "Bismarck", "Kelly Armstrong", "Kevin Cramer", "John Hoeven"],
  ["OH", "Ohio", "Columbus", "Mike DeWine", "Sherrod Brown", "Bernie Moreno"],
  ["OK", "Oklahoma", "Oklahoma City", "Kevin Stitt", "Kevin Hern", "James Lankford"],
  ["OR", "Oregon", "Salem", "Tina Kotek", "Jeff Merkley", "Ron Wyden"],
  ["PA", "Pennsylvania", "Harrisburg", "Josh Shapiro", "John Fetterman", "David McCormick"],
  ["RI", "Rhode Island", "Providence", "Dan McKee", "Jack Reed", "Sheldon Whitehouse"],
  ["SC", "South Carolina", "Columbia", "Henry McMaster", "Darline Graham", "Tim Scott"],
  ["SD", "South Dakota", "Pierre", "Larry Rhoden", "Mike Rounds", "John Thune"],
  ["TN", "Tennessee", "Nashville", "Bill Lee", "Marsha Blackburn", "Bill Hagerty"],
  ["TX", "Texas", "Austin", "Greg Abbott", "John Cornyn", "Ted Cruz"],
  ["UT", "Utah", "Salt Lake City", "Spencer Cox", "John R. Curtis", "Mike Lee"],
  ["VT", "Vermont", "Montpelier", "Phil Scott", "Bernard Sanders", "Peter Welch"],
  ["VA", "Virginia", "Richmond", "Abigail Spanberger", "Tim Kaine", "Mark R. Warner"],
  ["WA", "Washington", "Olympia", "Bob Ferguson", "Maria Cantwell", "Patty Murray"],
  ["WV", "West Virginia", "Charleston", "Patrick Morrisey", "Shelley Moore Capito", "James C. Justice"],
  ["WI", "Wisconsin", "Madison", "Tony Evers", "Tammy Baldwin", "Ron Johnson"],
  ["WY", "Wyoming", "Cheyenne", "Mark Gordon", "John Barrasso", "Cynthia M. Lummis"]
];
/* Resmî cevap notu: DC ve bölgelerde vali/senatör yoktur (USCIS testupdates) */
const DC_OFFICIALS = { capital: "D.C. is not a state and does not have a capital", governor: "D.C. does not have a governor", senator1: "D.C. has no U.S. senators", senator2: "" };

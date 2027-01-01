# Fig learns

Open [the standalone page](../../public/fig.html) in a browser or visit `/fig.html` on the game site.
The page runs offline once downloaded.
It keeps the lessons in memory in that tab.
It never reads or changes a Snapyard save.

Rolling controls the ball, Waving controls the robot and Rain changes the weather.
Until you choose **Play ball** or **Say hello**, the fox stays in the middle.
A lesson trains the network, then Fig moves according to the new prediction.
The three switches feed four hidden neurons and one Friendly score.
At 50% or above Fig visits the robot.
The other choice is the ball.

Training adjusts the 16 connection weights and five biases by backpropagation.
It rehearses the latest example for each other scene.
The gold line shows the connection with the largest change.
Select a line to inspect it or open the table of all 21 values.
The score can change when you flip a switch, but the weights only change when you teach or reset.

Try **Say hello** in sunshine, then turn on Rain and teach **Play ball**.
Turn off Rain to see if Fig remembers the first lesson.
**Run again** repeats the decision without training.
**Reset** clears the examples and returns to the waiting fox.
The expandable explanation includes a prompt to make a similar demo.

Run `npm run scenes -- figLearns` to try both first lessons, compare weights through a replay and check the phone layout.
